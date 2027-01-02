extends Node2D

enum GameState { MENU, PLAYING, WAVE_CLEAR, SHOP, PAUSED, GAMEOVER }

var state: GameState = GameState.MENU
var current_wave: int = 1
var current_danger: int = 1
var run_time_survived: float = 0.0
var kills: int = 0
var elites_defeated: int = 0
var run_chest_spores: int = 0
var wave_took_damage: bool = false
var wave_chest_dropped: bool = false
var wave_clear_timer: float = 0.0

# Core scene nodes (built in GDScript-first pattern)
var arena: ArenaManager
var vfx: VfxManager
var camera: GameCamera
var wave_director: WaveDirector
var hazard_director: HazardDirector
var event_director: EventDirector

var world_entities_root: Node2D
var ui_layer: CanvasLayer
var touch_controls: TouchControls
var hud: HudOverlay
var menu_screens: MenuScreens
var shop_modals: ShopAndModals

# Actors & Entities
var player1: PlayerActor = null
var player2: PlayerActor = null
var clones: Array[Dictionary] = [] # {actor, owner_id, lifetime, orbit_angle}
var enemies: Array[EnemyActor] = []
var projectiles: Array[ProjectileEntity] = []
var xp_gems: Array[XpGem] = []
var powerups: Array[PowerUpPickup] = []
var loot_chests: Array[LootChest] = []
var ground_zones: Array[GroundZone] = []

var _next_enemy_uid: int = 1
var _powerup_spawn_timer: float = 11.0
var _last_powerup_kind: String = ""
var _pit_damage_timer: float = 0.0
var _attract_timer: float = 0.8
var _attract_angle: float = 0.0

# Shop State (Host P1 + Guest P2 independent shops in Co-op)
var host_shop_offers: Array[Dictionary] = []
var host_reroll_count: int = 0
var host_shop_ready: bool = false
var guest_shop_offers: Array[Dictionary] = []
var guest_reroll_count: int = 0
var guest_shop_ready: bool = false
var guest_remote_shop_data: Dictionary = {}

# Local Wi-Fi Co-op Networking state (Client-side prediction + interpolation)
var _guest_input_move: Vector2 = Vector2.ZERO
var _guest_input_dash: bool = false
var _net_snap_timer: float = 0.0
var _net_input_timer: float = 0.0
var _interp_p1: Vector2 = GameConfig.ARENA_CENTER
var _interp_p2: Vector2 = GameConfig.ARENA_CENTER
var _interp_enemies: Dictionary = {} # uid -> {node, target_pos}


func _ready() -> void:
	_build_world_tree()
	_connect_signals()
	_enter_menu_attract_mode()


func _build_world_tree() -> void:
	arena = ArenaManager.new()
	arena.name = "ArenaManager"
	add_child(arena)

	world_entities_root = Node2D.new()
	world_entities_root.name = "WorldEntities"
	world_entities_root.y_sort_enabled = false
	add_child(world_entities_root)

	wave_director = WaveDirector.new()
	wave_director.name = "WaveDirector"
	wave_director.z_index = 3
	add_child(wave_director)

	hazard_director = HazardDirector.new()
	hazard_director.name = "HazardDirector"
	add_child(hazard_director)

	event_director = EventDirector.new()
	event_director.name = "EventDirector"
	add_child(event_director)

	vfx = VfxManager.new()
	vfx.name = "VfxManager"
	add_child(vfx)

	camera = GameCamera.new()
	camera.name = "GameCamera"
	add_child(camera)

	ui_layer = CanvasLayer.new()
	ui_layer.name = "UILayer"
	ui_layer.layer = 10
	add_child(ui_layer)

	touch_controls = TouchControls.new()
	touch_controls.visible = false
	ui_layer.add_child(touch_controls)

	hud = HudOverlay.new()
	hud.visible = false
	ui_layer.add_child(hud)

	menu_screens = MenuScreens.new()
	ui_layer.add_child(menu_screens)

	shop_modals = ShopAndModals.new()
	ui_layer.add_child(shop_modals)


func _connect_signals() -> void:
	wave_director.enemy_spawn_requested.connect(_on_spawn_enemy)
	wave_director.wave_completed.connect(_on_wave_completed)

	hazard_director.meteor_impacted.connect(_on_meteor_impacted)
	hazard_director.beam_tick_hit.connect(_on_beam_tick_hit)
	hazard_director.beam_spark_requested.connect(func(pos: Vector2) -> void:
		vfx.spawn_gpu_burst(pos, GameConfig.COL_LASER_SCORCH, 5, 55.0, 140.0, 0.24, true)
	)

	event_director.event_started.connect(_on_random_event_started)
	event_director.golden_swarm_spawn_requested.connect(_on_golden_swarm_spawn)
	event_director.altar_completed.connect(_on_altar_completed)
	event_director.crystal_broken.connect(_on_crystal_broken)
	event_director.darkness_toggled.connect(_on_darkness_toggled)

	touch_controls.dash_pressed.connect(_on_local_dash_pressed)
	hud.pause_requested.connect(_toggle_pause)

	menu_screens.start_solo_requested.connect(_on_start_solo_run)
	menu_screens.start_coop_host_requested.connect(_on_start_coop_host_run)
	menu_screens.settings_closed.connect(func() -> void:
		if state == GameState.PAUSED:
			shop_modals.show_pause()
	)

	shop_modals.buy_offer_requested.connect(_on_buy_offer)
	shop_modals.sell_weapon_requested.connect(_on_sell_weapon)
	shop_modals.reroll_requested.connect(_on_reroll_shop)
	shop_modals.next_wave_or_ready_requested.connect(_on_shop_next_or_ready)
	shop_modals.resume_requested.connect(_resume_game)
	shop_modals.open_pause_settings_requested.connect(func() -> void: menu_screens.show_settings("pause"))
	shop_modals.return_to_menu_confirmed.connect(_return_to_main_menu)
	shop_modals.continue_solo_requested.connect(_continue_solo_after_disconnect)
	shop_modals.retry_run_requested.connect(_retry_current_run)

	NetworkManager.run_start_received.connect(_on_guest_run_start_received)
	NetworkManager.snapshot_received.connect(_on_guest_snapshot_received)
	NetworkManager.guest_input_received.connect(_on_host_guest_input_received)
	NetworkManager.net_event_received.connect(_on_guest_net_event_received)
	NetworkManager.shop_sync_received.connect(_on_guest_shop_sync_received)
	NetworkManager.shop_action_received.connect(_on_host_shop_action_received)
	NetworkManager.peer_disconnected_graceful.connect(_on_peer_disconnected)


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		if state == GameState.PLAYING:
			_toggle_pause()
		elif state == GameState.PAUSED:
			_resume_game()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("pause"):
		if state == GameState.PLAYING or state == GameState.PAUSED:
			_toggle_pause()
	elif event.is_action_pressed("dash"):
		if state == GameState.PLAYING:
			_on_local_dash_pressed()


# ==============================================================================
# RUN LIFECYCLE & ATTRACT-MODE LIVE MENU
# ==============================================================================
func _clear_world_entities() -> void:
	for arr in [enemies, projectiles, xp_gems, powerups, loot_chests, ground_zones]:
		for node in arr:
			if is_instance_valid(node):
				node.queue_free()
		arr.clear()
	for c in clones:
		if is_instance_valid(c["actor"]):
			c["actor"].queue_free()
	clones.clear()
	if is_instance_valid(player1):
		player1.queue_free()
		player1 = null
	if is_instance_valid(player2):
		player2.queue_free()
		player2 = null
	_interp_enemies.clear()
	wave_director.clear_all()
	hazard_director.clear_all()
	event_director.clear_wave_event()
	vfx.clear_all()
	arena.set_darkness_mode(false)


func _enter_menu_attract_mode() -> void:
	state = GameState.MENU
	_clear_world_entities()
	arena.reset_run(101)
	arena.configure_for_wave(1, "open", "fungal")

	player1 = _create_player_actor(GameConfig.ARENA_CENTER, 1, "host", "classic", "bone_scythe", {})
	player1.add_weapon("spine_shooter", 1)
	camera.snap_to(GameConfig.ARENA_CENTER)

	hud.visible = false
	touch_controls.visible = false
	shop_modals.hide_all()
	menu_screens.show_main_menu()
	AudioManager.combat_sfx_enabled = false
	AudioManager.set_bgm_mode("menu")


func _create_player_actor(pos: Vector2, p_id: int, variant: String, hero_id: String, starter_weapon: String, meta_bonuses: Dictionary, is_clone: bool = false) -> PlayerActor:
	var p: PlayerActor = PlayerActor.new()
	world_entities_root.add_child(p)
	p.configure(pos, p_id, variant, hero_id, starter_weapon, meta_bonuses, is_clone)
	p.step_dust_requested.connect(func(dpos: Vector2, dir: Vector2) -> void:
		vfx.spawn_step_dust(dpos, dir)
	)
	p.dash_started.connect(_on_player_dash_started)
	p.weapon_evolved.connect(_on_player_weapon_evolved)
	for rig in p.weapons:
		_wire_weapon_rig(rig, p)
	return p


func _wire_weapon_rig(rig: WeaponRig, owner_p: PlayerActor) -> void:
	if not rig.attack_melee_hit.is_connected(_on_weapon_melee_hit):
		rig.attack_melee_hit.connect(_on_weapon_melee_hit.bind(owner_p))
	if not rig.fire_ranged_projectile.is_connected(_on_weapon_fire_ranged):
		rig.fire_ranged_projectile.connect(_on_weapon_fire_ranged.bind(owner_p))


func _on_start_solo_run(hero_id: String, weapon_id: String, danger_level: int) -> void:
	NetworkManager.disconnect_all(true)
	_start_new_run(false, hero_id, weapon_id, danger_level)


func _on_start_coop_host_run(danger_level: int) -> void:
	if not NetworkManager.is_coop_host():
		return
	var h_hero: String = str(SaveManager.meta.get("selected_hero", "classic"))
	var h_weap: String = str(SaveManager.meta.get("selected_weapon", "spine_shooter"))
	_start_new_run(true, h_hero, h_weap, danger_level)


func _retry_current_run() -> void:
	if NetworkManager.is_coop_guest():
		return
	var h_hero: String = str(SaveManager.meta.get("selected_hero", "classic"))
	var h_weap: String = str(SaveManager.meta.get("selected_weapon", "spine_shooter"))
	_start_new_run(NetworkManager.is_coop_host(), h_hero, h_weap, current_danger)


func _start_new_run(is_coop: bool, host_hero: String, host_weapon: String, danger_level: int) -> void:
	_clear_world_entities()
	current_wave = 1
	current_danger = clampi(danger_level, 1, 5)
	run_time_survived = 0.0
	kills = 0
	elites_defeated = 0
	run_chest_spores = 0
	var run_seed: int = randi_range(1, 99999)
	arena.reset_run(run_seed)

	var meta_b: Dictionary = SaveManager.get_meta_bonuses()
	var p1_pos: Vector2 = GameConfig.ARENA_CENTER + (Vector2(-75.0, 0.0) if is_coop else Vector2.ZERO)
	player1 = _create_player_actor(p1_pos, 1, "host", host_hero, host_weapon, meta_b)

	if is_coop:
		var g_hero: String = str(NetworkManager.guest_loadout.get("hero_id", "classic"))
		var g_weap: String = str(NetworkManager.guest_loadout.get("starter_weapon", "spine_shooter"))
		player2 = _create_player_actor(GameConfig.ARENA_CENTER + Vector2(75.0, 0.0), 2, "guest", g_hero, g_weap, meta_b)
		NetworkManager.send_start_run({
			"seed": run_seed,
			"danger": current_danger,
			"host_hero": host_hero,
			"host_weapon": host_weapon,
			"guest_hero": g_hero,
			"guest_weapon": g_weap,
		})

	menu_screens.hide_all()
	shop_modals.hide_all()
	hud.visible = true
	touch_controls.visible = true
	touch_controls.reset_state()
	camera.snap_to(player1.global_position)
	_begin_wave(1)


func _on_guest_run_start_received(cfg: Dictionary) -> void:
	_clear_world_entities()
	current_wave = 1
	current_danger = int(cfg.get("danger", 1))
	run_time_survived = 0.0
	kills = 0
	elites_defeated = 0
	run_chest_spores = 0
	arena.reset_run(int(cfg.get("seed", 1)))
	arena.configure_for_wave(1)

	var meta_b: Dictionary = SaveManager.get_meta_bonuses()
	player1 = _create_player_actor(GameConfig.ARENA_CENTER + Vector2(-75.0, 0.0), 1, "host", str(cfg.get("host_hero", "classic")), str(cfg.get("host_weapon", "spine_shooter")), meta_b)
	player2 = _create_player_actor(GameConfig.ARENA_CENTER + Vector2(75.0, 0.0), 2, "guest", str(cfg.get("guest_hero", "classic")), str(cfg.get("guest_weapon", "spine_shooter")), meta_b)
	_interp_p1 = player1.global_position
	_interp_p2 = player2.global_position

	state = GameState.PLAYING
	menu_screens.hide_all()
	shop_modals.hide_all()
	hud.visible = true
	touch_controls.visible = true
	touch_controls.reset_state()
	camera.snap_to(player2.global_position)
	AudioManager.combat_sfx_enabled = true
	AudioManager.set_bgm_mode("combat")


func _begin_wave(wave_num: int) -> void:
	current_wave = wave_num
	state = GameState.PLAYING
	wave_took_damage = false
	wave_chest_dropped = false

	# Clear leftover combat clutter cleanly
	for arr in [enemies, projectiles, xp_gems, powerups, loot_chests, ground_zones]:
		for node in arr:
			if is_instance_valid(node):
				node.queue_free()
		arr.clear()
	for c in clones:
		if is_instance_valid(c["actor"]):
			c["actor"].queue_free()
	clones.clear()

	arena.configure_for_wave(wave_num)
	var is_coop: bool = NetworkManager.is_coop_host() and is_instance_valid(player2)

	# Reset players safely outside rocks & lava/venom pools
	if is_instance_valid(player1):
		var s1: Vector2 = arena.get_safe_spawn_point(GameConfig.ARENA_CENTER + (Vector2(-75.0, 0.0) if is_coop else Vector2.ZERO), player1.radius)
		player1.global_position = s1
		player1.hp = player1.max_hp
		player1.downed = false
		player1.stealth_timer = 0.0
		player1.shield_timer = 0.0
		player1.shield_hits = 0
		player1.clone_timer = 0.0
		player1.bomb_fx_timer = 0.0
		player1.update_weapon_slots(0.0, true)
	if is_instance_valid(player2):
		var s2: Vector2 = arena.get_safe_spawn_point(GameConfig.ARENA_CENTER + Vector2(75.0, 0.0), player2.radius)
		player2.global_position = s2
		player2.hp = player2.max_hp
		player2.downed = false
		player2.stealth_timer = 0.0
		player2.shield_timer = 0.0
		player2.shield_hits = 0
		player2.clone_timer = 0.0
		player2.bomb_fx_timer = 0.0
		player2.update_weapon_slots(0.0, true)

	var cursed_spd: float = 1.20 if (is_instance_valid(player1) and player1.has_cursed("greedy_abyss")) else 1.0
	var cursed_den: float = 1.20 if (is_instance_valid(player1) and player1.has_cursed("frenzy_spores")) else 1.0

	var wdef: Dictionary = wave_director.start_wave(wave_num, is_coop, current_danger, cursed_spd, cursed_den)
	hazard_director.configure_for_wave(wdef, is_coop)
	event_director.configure_for_wave(wave_num, float(wdef["duration"]))
	_powerup_spawn_timer = randf_range(9.0, 13.0)

	var is_ch: bool = bool(wdef.get("is_challenge", false))
	AudioManager.combat_sfx_enabled = true
	AudioManager.set_bgm_mode("challenge" if is_ch else "combat")
	if wave_num == 1 or wave_num == 6 or wave_num == 11:
		hud.show_toast(Localization.tr_key("biome_%s" % arena.current_biome), GameConfig.COL_AMBER_BRIGHT, 2.5)

	if is_coop:
		NetworkManager.send_net_event({"t": "wave_start", "wave": wave_num, "layout": arena.current_layout, "biome": arena.current_biome})


# ==============================================================================
# MAIN 60HZ SIMULATION LOOP
# ==============================================================================
func _physics_process(delta: float) -> void:
	var dt: float = minf(delta, 0.05)

	if state == GameState.MENU:
		_step_attract_mode(dt)
		return
	if state == GameState.PAUSED or state == GameState.SHOP or state == GameState.GAMEOVER:
		return

	if NetworkManager.is_coop_guest():
		_step_guest_client(dt)
		return

	if state == GameState.WAVE_CLEAR:
		wave_clear_timer -= dt
		_step_gems_only(dt)
		if wave_clear_timer <= 0.0:
			_open_shop_phase()
		return

	# Active PLAYING simulation (Solo or Co-op Host)
	run_time_survived += dt
	var active_players: Array = _get_active_players()

	# 1. Step Player 1 (local input) and Player 2 (remote Wi-Fi guest input)
	var move_p1: Vector2 = touch_controls.get_combined_move_vector()
	if is_instance_valid(player1):
		player1.step_actor(dt, move_p1)
		touch_controls.set_dash_ratio(player1.get_dash_cooldown_ratio())
		camera.set_follow_target(player1.global_position, player1.velocity)

	if is_instance_valid(player2):
		if _guest_input_dash:
			_guest_input_dash = false
			player2.try_dash(_guest_input_move)
		player2.step_actor(dt, _guest_input_move)

	# 2. Swift Spore toxic dash trail clouds (organic GPUParticles2D!)
	for p in active_players:
		if p.is_dashing and bool(GameData.HEROES[p.hero_id]["toxic_dash"]):
			p.dash_trail_timer -= dt
			if p.dash_trail_timer <= 0.0:
				p.dash_trail_timer = 0.055
				_spawn_ground_zone(p.global_position, "toxic_spore", 46.0, maxi(9, roundi(12.0 * p.get_melee_damage_mult())), 3.2)
				vfx.spawn_toxic_cloud_emitter(p.global_position, 46.0, 2.8, Color("#7e5ce6"))

	# 3. Co-op Downed Revive check (stand inside downed teammate's ring for 2.5s!)
	if is_instance_valid(player1) and is_instance_valid(player2):
		_step_coop_revive(dt, player1, player2)
		_step_coop_revive(dt, player2, player1)

	# 4. Update Weapons for players + active Battle Clones
	for p in active_players:
		if p.is_alive():
			_step_actor_weapons(dt, p)
	_step_clones(dt)

	# 5. Wave Director, Random Events, Sky Hazards, Map Power-Ups
	wave_director.step_wave(dt, active_players, enemies, arena)
	event_director.step_events(dt, wave_director.time_remaining, active_players, arena)
	hazard_director.step_hazards(dt, active_players)
	_step_powerups(dt, active_players)
	_step_loot_chests(dt, active_players)
	_step_ground_zones(dt, active_players)

	# 6. Lava/Venom Pool damage ticks (both ground enemies if forced in & players)
	_step_hazard_pool_ticks(dt, active_players)

	# 7. Step Enemies + Boids Separation + Contact Damage / Perfect Dodge
	_step_enemies(dt, active_players)

	# 8. Step Projectiles (with real Godot wall/rock physics raycast & Ricochet Bow bounce!)
	_step_projectiles(dt, active_players)

	# 9. Step XP Shards & Lightning Magnet relic
	_step_gems_only(dt)

	# 10. Check defeat
	var any_alive: bool = false
	for p in active_players:
		if p.is_alive():
			any_alive = true
			break
	if not any_alive and not active_players.is_empty():
		_trigger_game_over()
		return

	# 11. Update HUD
	var is_ch: bool = bool(wave_director.wave_def.get("is_challenge", false))
	hud.update_hud(dt, player1, player2, current_wave, is_ch, wave_director.time_remaining, kills, camera)

	# 12. Host broadcasts compact 20Hz snapshot to Wi-Fi Guest
	if NetworkManager.is_coop_host():
		_net_snap_timer -= dt
		if _net_snap_timer <= 0.0:
			_net_snap_timer = 0.05
			_send_host_snapshot()


func _step_attract_mode(dt: float) -> void:
	if not is_instance_valid(player1):
		return
	_attract_angle += dt * 0.65
	var desired: Vector2 = GameConfig.ARENA_CENTER + Vector2(cos(_attract_angle) * 240.0, sin(_attract_angle * 1.4) * 140.0)
	var move_v: Vector2 = (desired - player1.global_position).limit_length(120.0) / 120.0
	player1.step_actor(dt, move_v)
	camera.set_follow_target(player1.global_position)
	_step_actor_weapons(dt, player1)

	_attract_timer -= dt
	if _attract_timer <= 0.0 and enemies.size() < 7:
		_attract_timer = 1.6
		var pos: Vector2 = player1.global_position + Vector2.from_angle(randf() * TAU) * 320.0
		pos = arena.get_safe_spawn_point(pos, 16.0)
		_on_spawn_enemy("swarmer" if randf() < 0.7 else "flyer", pos, 0.7, 0.85, "", false)

	_step_enemies(dt, [player1])
	_step_projectiles(dt, [player1])
	_step_gems_only(dt)
	player1.hp = player1.max_hp # Attract hero never dies!


func _get_active_players() -> Array:
	var list: Array = []
	if is_instance_valid(player1):
		list.append(player1)
	if is_instance_valid(player2):
		list.append(player2)
	return list


func _on_local_dash_pressed() -> void:
	if state != GameState.PLAYING:
		return
	var mv: Vector2 = touch_controls.get_combined_move_vector()
	if NetworkManager.is_coop_guest():
		if is_instance_valid(player2) and player2.try_dash(mv):
			AudioManager.play_sfx("dash")
			NetworkManager.send_guest_input({"mx": mv.x, "my": mv.y, "dash": true})
		return
	if is_instance_valid(player1) and player1.try_dash(mv):
		AudioManager.play_sfx("dash")
		AudioManager.vibrate_ms(18)


func _on_player_dash_started(p: PlayerActor, _dir: Vector2) -> void:
	if NetworkManager.is_coop_guest():
		return
	# Dash Mines rule-breaker relic!
	if p.has_relic("dash_mines"):
		_spawn_ground_zone(p.global_position, "dash_mine", 54.0, maxi(32, roundi(42.0 * p.get_melee_damage_mult())), 10.0)
	# Immediate check for Perfect Dodge (dashing right beside imminent enemy attack or enemy projectile!)
	_check_perfect_dodge(p)


func _check_perfect_dodge(p: PlayerActor) -> bool:
	if p.perfect_dodge_window <= 0.0 or p.perfect_dodge_cooldown > 0.0 or p.is_clone:
		return false
	var triggered: bool = false
	var r_sq: float = GameConfig.PERFECT_DODGE_RADIUS * GameConfig.PERFECT_DODGE_RADIUS
	for pr in projectiles:
		if is_instance_valid(pr) and pr.alive and not pr.is_player:
			if p.global_position.distance_squared_to(pr.global_position) <= r_sq:
				triggered = true
				break
	if not triggered:
		for e in enemies:
			if is_instance_valid(e) and e.alive and (e.state == "charge" or e.state == "prime" or p.global_position.distance_squared_to(e.global_position) <= (e.radius + p.radius + 30.0) * (e.radius + p.radius + 30.0)):
				if p.global_position.distance_squared_to(e.global_position) <= r_sq:
					triggered = true
					break
	if not triggered:
		return false

	var combo: int = p.register_perfect_dodge()
	AudioManager.play_sfx("perfect_dodge")
	AudioManager.vibrate_ms(26)
	vfx.trigger_perfect_dodge_slowmo(p.global_position, camera)
	SaveManager.add_challenge_progress("ch_dodge_15", 1)

	# Counter-shockwave damage & pushback to surrounding bugs!
	var shock_dmg: int = maxi(16, roundi((18.0 + float(combo) * 6.0) * p.get_melee_damage_mult()))
	for e in enemies:
		if is_instance_valid(e) and e.is_targetable():
			if p.global_position.distance_squared_to(e.global_position) <= 130.0 * 130.0:
				var away: Vector2 = (e.global_position - p.global_position).normalized()
				_damage_enemy(e, shock_dmg, away, 320.0, p, false, GameConfig.COL_AMBER_BRIGHT)
	return true


func _on_player_weapon_evolved(evo_id: String, rig: WeaponRig) -> void:
	if is_instance_valid(player1) and rig.get_parent() == player1._weapons_root:
		AudioManager.play_sfx("evolve")
		vfx.spawn_explosion(player1.global_position, 110.0, GameConfig.COL_AMBER_GOLD, Color.WHITE)
		hud.show_toast(Localization.tr_fmt("evo_banner_fmt", [Localization.tr_key("evo_%s" % evo_id)]), GameConfig.COL_AMBER_BRIGHT, 3.2)
		SaveManager.add_challenge_progress("ch_evolve_1", 1)


# ==============================================================================
# COMBAT: WEAPONS, EVOLUTIONS, PROJECTILES, DAMAGE & RELICS
# ==============================================================================
func _step_actor_weapons(dt: float, actor: PlayerActor) -> void:
	var closest_overall: EnemyActor = null
	var best_d_sq: float = 460.0 * 460.0
	for e in enemies:
		if is_instance_valid(e) and e.is_targetable():
			var d_sq: float = actor.global_position.distance_squared_to(e.global_position)
			if d_sq < best_d_sq:
				best_d_sq = d_sq
				closest_overall = e
	if closest_overall != null:
		actor.look_angle = lerp_angle(actor.look_angle, (closest_overall.global_position - actor.global_position).angle(), 1.0 - exp(-14.0 * dt))
	else:
		actor.look_angle = lerp_angle(actor.look_angle, actor.facing_angle, 1.0 - exp(-10.0 * dt))

	for rig in actor.weapons:
		_wire_weapon_rig(rig, actor)
		var eff_range: float = actor.get_weapon_range(rig)
		var nearest: EnemyActor = _find_nearest_enemy(actor.global_position, eff_range)
		rig.update_combat(dt, actor.global_position, actor.facing_sign, eff_range, actor.get_weapon_cooldown(rig), actor.get_attack_speed_mult(), nearest, enemies)


func _find_nearest_enemy(origin: Vector2, max_range: float) -> EnemyActor:
	var best: EnemyActor = null
	var best_d: float = INF
	for e in enemies:
		if not is_instance_valid(e) or not e.is_targetable():
			continue
		var d_sq: float = origin.distance_squared_to(e.global_position)
		var reach: float = max_range + e.radius
		if d_sq <= reach * reach and d_sq < best_d:
			best_d = d_sq
			best = e
	return best


func _on_weapon_melee_hit(rig: WeaponRig, hits: Array, is_evolved: bool, owner_p: PlayerActor) -> void:
	if not is_instance_valid(owner_p):
		return
	var base_dmg: int = owner_p.get_weapon_damage(rig)
	var def: Dictionary = GameData.WEAPONS[rig.weapon_id]
	var kb: float = float(def["knockback"])
	var crit_chance: float = owner_p.get_crit_chance()

	# Also smash destructible crystals in melee swing!
	event_director.damage_crystals_in_radius(rig.global_position, 56.0, base_dmg)

	for e in hits:
		if not is_instance_valid(e) or not e.is_targetable():
			continue
		var is_crit: bool = randf() < crit_chance
		var dmg: int = roundi(float(base_dmg) * 1.65) if is_crit else base_dmg
		var away: Vector2 = (e.global_position - owner_p.global_position).normalized()
		if away.length_squared() < 0.01:
			away = Vector2.from_angle(rig.aim_angle)
		_damage_enemy(e, dmg, away, kb, owner_p, is_crit, GameConfig.COL_AMBER_BRIGHT if is_crit else Color.WHITE)

		# Legendary Melee Evolutions!
		if is_evolved and rig.evolution_id == "thunder_spear":
			_trigger_chain_lightning(e.global_position, roundi(float(dmg) * 0.65), 3, e, owner_p)
		elif is_evolved and rig.evolution_id == "blood_cyclone_claws" and is_crit and randf() < 0.35:
			owner_p.hp = mini(owner_p.max_hp, owner_p.hp + 3)


func _on_weapon_fire_ranged(rig: WeaponRig, muzzle: Vector2, angle: float, is_evolved: bool, owner_p: PlayerActor) -> void:
	if not is_instance_valid(owner_p):
		return
	var def: Dictionary = GameData.WEAPONS[rig.weapon_id]
	var style: String = str(def.get("projectile_style", "spine"))
	var bounces: int = 0
	var leaves_fire: bool = false
	var splash: float = float(def.get("splash_radius", 0.0)) * (1.0 + float(rig.tier - 1) * 0.1)

	if is_evolved:
		if rig.evolution_id == "ricochet_bow":
			style = "ricochet_bolt"
			bounces = 4
		elif rig.evolution_id == "magma_cannon":
			style = "magma_shell"
			splash *= 1.45
			leaves_fire = true
		elif rig.evolution_id == "plague_scepter":
			style = "plague_orb"
			splash *= 1.40

	var is_crit: bool = randf() < owner_p.get_crit_chance()
	var dmg: int = owner_p.get_weapon_damage(rig)
	if is_crit:
		dmg = roundi(float(dmg) * 1.65)
	var spd: float = float(def.get("projectile_speed", 620.0)) * owner_p.get_projectile_speed_mult() * (1.15 if is_evolved else 1.0)

	var proj: ProjectileEntity = ProjectileEntity.new()
	world_entities_root.add_child(proj)
	proj.configure({
		"is_player": true,
		"owner_player_id": owner_p.player_id,
		"style": style,
		"pos": muzzle,
		"vel": Vector2.from_angle(angle) * spd,
		"radius": float(def.get("projectile_radius", 7.0)) * (1.25 if is_evolved else 1.0),
		"damage": dmg,
		"knockback": float(def["knockback"]),
		"lifetime": float(def.get("projectile_lifetime", 0.65)) * owner_p.get_range_mult() * (1.35 if bounces > 0 else 1.0),
		"pierce": owner_p.get_bonus_pierce(),
		"bounces": bounces,
		"splash_radius": splash,
		"leaves_fire_pool": leaves_fire,
		"is_crit": is_crit,
	})
	projectiles.append(proj)

	AudioManager.play_sfx("shot_ember" if (style == "ember" or style == "magma_shell") else ("shot_venom" if (style == "venom" or style == "plague_orb") else "shot_spine"))
	if owner_p == player1:
		camera.add_trauma(0.035 if style == "magma_shell" else 0.015, -Vector2.from_angle(angle))


func _damage_enemy(enemy: EnemyActor, amount: int, knock_dir: Vector2, knock_force: float, attacker: PlayerActor, is_crit: bool = false, txt_col: Color = Color.WHITE) -> void:
	if not is_instance_valid(enemy) or not enemy.is_targetable():
		return
	var res: Dictionary = enemy.take_damage(amount, knock_dir, knock_force)
	var applied: int = int(res["applied"])
	if applied <= 0:
		return

	var col: Color = Color("#9bb0c2") if bool(res["blocked_frontal"]) else (GameConfig.COL_AMBER_BRIGHT if is_crit else txt_col)
	vfx.spawn_floating_text(enemy.global_position + Vector2(0.0, -enemy.radius), "%d%s" % [applied, "!" if is_crit else ""], col, 1.24 if is_crit else 1.0)
	var def: Dictionary = GameData.ENEMIES[enemy.archetype]
	vfx.spawn_hit_sparks(enemy.global_position, knock_dir, def["body_color"])

	# Cursed Deal Volatile Core: Critical hits explode!
	if is_crit and is_instance_valid(attacker) and attacker.has_cursed("volatile_core"):
		vfx.spawn_explosion(enemy.global_position, 68.0, GameConfig.COL_EMBER, GameConfig.COL_AMBER_BRIGHT)
		for other in enemies:
			if is_instance_valid(other) and other != enemy and other.is_targetable():
				if enemy.global_position.distance_squared_to(other.global_position) <= 78.0 * 78.0:
					other.take_damage(maxi(6, roundi(float(applied) * 0.5)), (other.global_position - enemy.global_position).normalized(), 150.0)

	if bool(res["killed"]):
		_handle_enemy_killed(enemy, knock_dir, attacker)
	else:
		if is_crit:
			vfx.trigger_micro_hitstop(GameConfig.HITSTOP_MICRO_SEC)
		AudioManager.play_sfx("hit_heavy" if (enemy.archetype == "charger" or enemy.elite_kind != "" or is_crit) else "hit_soft")


func _handle_enemy_killed(enemy: EnemyActor, hit_dir: Vector2, attacker: PlayerActor) -> void:
	kills += 1
	if state == GameState.PLAYING:
		SaveManager.add_challenge_progress("ch_kills_500", 1)

	var def: Dictionary = GameData.ENEMIES[enemy.archetype]
	var pos: Vector2 = enemy.global_position
	var is_elite: bool = enemy.elite_kind != ""

	# Cartoon Dissolve Shader corpse + GPUParticles2D burst!
	vfx.spawn_dissolve_corpse(pos, enemy.get_sprite_texture(), enemy.get_effective_draw_size(), enemy.facing_sign, GameConfig.COL_AMBER_BRIGHT if is_elite else def["body_color"])
	vfx.spawn_death_burst(pos, def["body_color"], enemy.radius, hit_dir)

	# Rule-Breaker Relic: Spore Burst on Death!
	if is_instance_valid(attacker) and attacker.has_relic("spore_burst"):
		_spawn_ground_zone(pos, "toxic_spore", 54.0, maxi(10, roundi(14.0 * attacker.get_melee_damage_mult())), 2.6)
		vfx.spawn_toxic_cloud_emitter(pos, 54.0, 2.2, GameConfig.COL_VENOM)

	# Splitter Elite bursts into 3 fast mini-swarmers!
	if enemy.elite_kind == "splitter" and not enemy.is_mini_splitter:
		for s in range(3):
			var a: float = (float(s) * TAU / 3.0) + randf_range(-0.2, 0.2)
			var mpos: Vector2 = arena.get_safe_spawn_point(pos + Vector2.from_angle(a) * 24.0, 12.0, 22.0)
			var mini: EnemyActor = _spawn_enemy_instance("swarmer", mpos, 0.72, 1.45, "", false)
			mini.is_mini_splitter = true
			mini.radius = 11.0
			mini._setup_visuals()
			mini.knockback_vel = Vector2.from_angle(a) * 180.0
		vfx.spawn_ring(pos, 62.0, Color("#8a4bc4"), 4.0, 0.28)

	# Drops: XP Shards + Golden Bug Spores + Challenge Wave Loot Crate!
	var gem_xp: int = roundi(float(def["xp"]) * (2.2 if is_elite else 1.0))
	var gem_sh: int = roundi(float(def["shards"]) * (2.4 if is_elite else 1.0))
	var tier_str: String = "golden" if enemy.is_golden_bug else ("large" if is_elite else ("medium" if gem_sh >= 3 else "small"))
	if enemy.is_golden_bug:
		gem_sh = 14
		run_chest_spores += 6
	_spawn_xp_gem(pos, gem_xp, gem_sh, tier_str)

	if is_elite:
		elites_defeated += 1
		SaveManager.add_challenge_progress("ch_elites_10", 1)
		SaveManager.add_challenge_progress("ch_elites_35", 1)
		AudioManager.play_sfx("elite_death")
		camera.add_trauma(0.24)
		vfx.trigger_micro_hitstop(GameConfig.HITSTOP_MICRO_SEC)
		# Challenge Waves (5, 10, 15...) drop boss_chest.png Loot Crate from elites instead of Boss!
		if bool(wave_director.wave_def.get("is_challenge", false)) and not wave_chest_dropped:
			wave_chest_dropped = true
			_spawn_loot_chest(pos, 55 + current_wave * 8, 16 + current_wave * 2)
	else:
		AudioManager.play_sfx("enemy_death")
		camera.add_trauma(0.18 if enemy.archetype == "charger" else 0.04)

	enemies.erase(enemy)
	enemy.queue_free()


func _trigger_chain_lightning(origin: Vector2, dmg: int, jumps: int, exclude: EnemyActor, attacker: PlayerActor) -> void:
	var prev_pos: Vector2 = origin
	var visited: Dictionary = {}
	if exclude != null:
		visited[exclude.get_instance_id()] = true
	for _j in range(jumps):
		var best: EnemyActor = null
		var best_d: float = 220.0 * 220.0
		for e in enemies:
			if is_instance_valid(e) and e.is_targetable() and not visited.has(e.get_instance_id()):
				var d: float = prev_pos.distance_squared_to(e.global_position)
				if d < best_d:
					best_d = d
					best = e
		if best == null:
			break
		visited[best.get_instance_id()] = true
		vfx.spawn_lightning_bolt(prev_pos, best.global_position)
		prev_pos = best.global_position
		_damage_enemy(best, dmg, (best.global_position - origin).normalized(), 90.0, attacker, false, Color("#6be0ff"))


# ==============================================================================
# STEP SUBSYSTEMS: ENEMIES, PROJECTILES, POWER-UPS, ZONES, CLONES, REVIVE
# ==============================================================================
func _on_spawn_enemy(arch: String, pos: Vector2, hp_m: float, spd_m: float, elite_kind: String, is_golden: bool) -> void:
	_spawn_enemy_instance(arch, pos, hp_m, spd_m, elite_kind, is_golden)
	var col: Color = Color("#ffe066") if is_golden else GameData.ENEMIES[arch]["body_color"]
	vfx.spawn_ring(pos, 32.0, col, 3.0, 0.22)


func _spawn_enemy_instance(arch: String, pos: Vector2, hp_m: float, spd_m: float, elite_kind: String, is_golden: bool) -> EnemyActor:
	var e: EnemyActor = EnemyActor.new()
	world_entities_root.add_child(e)
	e.configure(_next_enemy_uid, arch, pos, hp_m, spd_m, current_wave, elite_kind, is_golden)
	_next_enemy_uid += 1
	e.action_emitted.connect(_on_enemy_action)
	enemies.append(e)
	return e


func _on_enemy_action(enemy: EnemyActor, ev: Dictionary) -> void:
	var t: String = str(ev["type"])
	if t == "spit_fire" or t == "ember_fire" or t == "sniper_fire":
		var dir: Vector2 = ev["dir"]
		var spd: float = float(ev["speed"])
		var dmg: int = int(ev["damage"])
		var style: String = "enemy_acid" if t == "spit_fire" else ("enemy_sniper" if t == "sniper_fire" else "enemy_ember")
		var angles: Array[float] = [dir.angle()]
		if t == "ember_fire" and bool(ev.get("spread", false)):
			angles = [dir.angle() - 0.14, dir.angle() + 0.14]
		for a in angles:
			var pr: ProjectileEntity = ProjectileEntity.new()
			world_entities_root.add_child(pr)
			pr.configure({
				"is_player": false, "style": style, "pos": ev["pos"], "vel": Vector2.from_angle(a) * spd,
				"radius": 8.0 if t != "sniper_fire" else 7.0, "damage": dmg, "lifetime": 2.4,
			})
			projectiles.append(pr)
	elif t == "burrow_trail":
		hazard_director.add_burrow_fissure(ev["from"], ev["to"])
		vfx.spawn_burrow_dust(ev["to"])
	elif t == "burrow_emerge":
		var pos: Vector2 = ev["pos"]
		vfx.spawn_rock_shatter(pos, 52.0)
		for p in _get_active_players():
			if p.is_alive() and p.global_position.distance_squared_to(pos) <= 58.0 * 58.0:
				_hit_player(p, int(ev["damage"]), pos)
		for k in range(4):
			var a: float = (float(k) * PI * 0.5) + randf_range(-0.2, 0.2)
			var pr: ProjectileEntity = ProjectileEntity.new()
			world_entities_root.add_child(pr)
			pr.configure({
				"is_player": false, "style": "enemy_pebble", "pos": pos,
				"vel": Vector2.from_angle(a) * float(ev["pebble_speed"]), "radius": 6.5, "damage": int(ev["pebble_damage"]), "lifetime": 1.4,
			})
			projectiles.append(pr)
	elif t == "drone_explode":
		var pos: Vector2 = ev["pos"]
		var rad: float = float(ev["radius"])
		AudioManager.play_sfx("explosion")
		camera.add_trauma(0.32)
		vfx.spawn_explosion(pos, rad, GameConfig.COL_BOMB_RED, GameConfig.COL_EMBER_BRIGHT)
		for p in _get_active_players():
			if p.is_alive() and p.global_position.distance_squared_to(pos) <= (rad + p.radius * 0.5) * (rad + p.radius * 0.5):
				_hit_player(p, int(ev["player_damage"]), pos)
		for other in enemies:
			if is_instance_valid(other) and other != enemy and other.is_targetable():
				if other.global_position.distance_squared_to(pos) <= (rad + other.radius) * (rad + other.radius):
					_damage_enemy(other, int(ev["enemy_damage"]), (other.global_position - pos).normalized(), 320.0, player1, false, GameConfig.COL_EMBER_BRIGHT)
		_spawn_xp_gem(pos, 14, 2, "medium")
		enemies.erase(enemy)
		enemy.queue_free()


func _step_enemies(dt: float, active_players: Array) -> void:
	# Smooth Brotato-style Enemy Separation Force so bugs stay distinct and never clump
	for i in range(enemies.size()):
		var a: EnemyActor = enemies[i]
		if not is_instance_valid(a) or not a.alive or a.state == "burrowed":
			continue
		for j in range(i + 1, enemies.size()):
			var b: EnemyActor = enemies[j]
			if not is_instance_valid(b) or not b.alive or b.state == "burrowed":
				continue
			var d: Vector2 = a.global_position - b.global_position
			var body_d: float = a.radius + b.radius + 2.0
			var min_d: float = a.radius + b.radius + 16.0
			var d_sq: float = d.length_squared()
			if d_sq < min_d * min_d:
				var dist: float = sqrt(d_sq)
				var dir: Vector2
				if dist <= 0.1:
					var ang: float = float((a.enemy_uid * 73 + b.enemy_uid * 37) % 360) * PI / 180.0
					dir = Vector2.from_angle(ang)
				else:
					dir = d / dist
				var force: float = (min_d - dist) * 9.5
				if dist < body_d:
					force += (body_d - dist) * 14.0
				var push: Vector2 = dir * force
				a.sep_vel += push
				b.sep_vel -= push

	for e_clamp in enemies:
		if is_instance_valid(e_clamp) and e_clamp.alive:
			e_clamp.sep_vel = e_clamp.sep_vel.limit_length(250.0)

	for i in range(enemies.size() - 1, -1, -1):
		var e: EnemyActor = enemies[i]
		if not is_instance_valid(e) or not e.alive:
			enemies.remove_at(i)
			continue

		# Pick closest living non-stealthed player (Stealth power-up makes enemies lose lock!)
		var target_p: PlayerActor = null
		var target_vis: bool = false
		var best_d: float = INF
		for p in active_players:
			if p.is_alive() and not p.is_stealthed():
				var d: float = e.global_position.distance_squared_to(p.global_position)
				if d < best_d:
					best_d = d
					target_p = p
					target_vis = true
		if target_p == null and not active_players.is_empty():
			target_p = active_players[0]

		var t_pos: Vector2 = target_p.global_position if is_instance_valid(target_p) else GameConfig.ARENA_CENTER
		var t_vel: Vector2 = target_p.velocity if is_instance_valid(target_p) else Vector2.ZERO
		e.step_enemy(dt, t_pos, t_vel, target_vis, arena)

		if not is_instance_valid(e) or not e.alive:
			continue

		# Contact damage / Perfect Dodge window check
		if e.can_deal_contact_damage():
			for p in active_players:
				if not p.is_alive():
					continue
				var reach: float = e.radius + p.radius - 2.0
				if e.global_position.distance_squared_to(p.global_position) <= reach * reach:
					if p.perfect_dodge_window > 0.0:
						_check_perfect_dodge(p)
					else:
						_hit_player(p, e.contact_damage, e.global_position)


func _step_projectiles(dt: float, active_players: Array) -> void:
	var w2d: World2D = get_world_2d()
	for i in range(projectiles.size() - 1, -1, -1):
		var pr: ProjectileEntity = projectiles[i]
		if not is_instance_valid(pr) or not pr.alive:
			if is_instance_valid(pr):
				pr.queue_free()
			projectiles.remove_at(i)
			continue

		var step_res: Dictionary = pr.step_physics(dt, w2d)
		if bool(step_res["hit_wall"]):
			var hp_pos: Vector2 = step_res["pos"]
			vfx.spawn_hit_sparks(hp_pos, step_res.get("normal", Vector2.UP), Color("#62e8ff") if bool(step_res["bounced"]) else GameConfig.COL_WARM_BONE)
			if bool(step_res["bounced"]):
				AudioManager.play_sfx("hit_soft", -4.0, 1.15, 1.32)
			elif pr.splash_radius > 0.0 and pr.is_player:
				_trigger_projectile_splash(pr, null)

		if not pr.alive:
			pr.queue_free()
			projectiles.remove_at(i)
			continue

		if pr.is_player:
			event_director.damage_crystals_in_radius(pr.global_position, pr.radius + 8.0, pr.damage)
			var owner_p: PlayerActor = player2 if (pr.owner_player_id == 2 and is_instance_valid(player2)) else player1
			for e in enemies:
				if not is_instance_valid(e) or not e.is_targetable() or pr.hit_ids.has(e.get_instance_id()):
					continue
				var reach: float = pr.radius + e.radius
				if pr.global_position.distance_squared_to(e.global_position) <= reach * reach:
					pr.hit_ids[e.get_instance_id()] = true
					_damage_enemy(e, pr.damage, pr.velocity.normalized(), pr.knockback, owner_p, pr.is_crit)
					if pr.splash_radius > 0.0:
						_trigger_projectile_splash(pr, e)
					if pr.pierce_left > 0:
						pr.pierce_left -= 1
					else:
						pr.alive = false
						break
		else:
			for p in active_players:
				if not p.is_alive():
					continue
				var reach: float = pr.radius + p.radius * 0.85
				if pr.global_position.distance_squared_to(p.global_position) <= reach * reach:
					if p.perfect_dodge_window > 0.0:
						_check_perfect_dodge(p)
					else:
						_hit_player(p, pr.damage, pr.global_position)
						if pr.style == "enemy_acid":
							_spawn_ground_zone(pr.global_position, "enemy_acid", 36.0, 9, 1.8)
						pr.alive = false
						break

		if not pr.alive:
			pr.queue_free()
			projectiles.remove_at(i)


func _trigger_projectile_splash(pr: ProjectileEntity, exclude: EnemyActor) -> void:
	var is_venom: bool = (pr.style == "venom" or pr.style == "plague_orb")
	var outer: Color = GameConfig.COL_VENOM if is_venom else GameConfig.COL_EMBER
	var core: Color = GameConfig.COL_VENOM_BRIGHT if is_venom else GameConfig.COL_EMBER_BRIGHT
	vfx.spawn_explosion(pr.global_position, pr.splash_radius, outer, core)
	AudioManager.play_sfx("explosion", -3.0)
	camera.add_trauma(0.14 if not is_venom else 0.08)

	if pr.leaves_fire_pool:
		_spawn_ground_zone(pr.global_position, "magma_patch", pr.splash_radius * 0.72, maxi(12, roundi(float(pr.damage) * 0.45)), 3.0)
	elif pr.style == "plague_orb":
		_spawn_ground_zone(pr.global_position, "toxic_spore", pr.splash_radius * 0.78, maxi(10, roundi(float(pr.damage) * 0.42)), 2.8)
		vfx.spawn_toxic_cloud_emitter(pr.global_position, pr.splash_radius * 0.78, 2.4, GameConfig.COL_VENOM)

	var owner_p: PlayerActor = player2 if (pr.owner_player_id == 2 and is_instance_valid(player2)) else player1
	var sp_dmg: int = maxi(1, roundi(float(pr.damage) * 0.72))
	for e in enemies:
		if is_instance_valid(e) and e != exclude and e.is_targetable():
			var reach: float = pr.splash_radius + e.radius
			if pr.global_position.distance_squared_to(e.global_position) <= reach * reach:
				_damage_enemy(e, sp_dmg, (e.global_position - pr.global_position).normalized(), pr.knockback * 0.75, owner_p, false, core)


func _hit_player(p: PlayerActor, raw_dmg: int, source_pos: Vector2) -> void:
	if not is_instance_valid(p) or not p.is_alive() or p.is_invulnerable() or p.is_clone:
		return
	if p.try_block_with_shield():
		AudioManager.play_sfx("shield_block")
		vfx.spawn_ring(p.global_position, 56.0, GameConfig.COL_SHIELD_BLUE, 4.5, 0.25)
		return

	var dealt: int = p.take_damage(raw_dmg)
	if dealt <= 0:
		return
	wave_took_damage = true
	AudioManager.play_sfx("player_hurt")
	AudioManager.vibrate_ms(40)
	vfx.spawn_floating_text(p.global_position + Vector2(0.0, -24.0), "-%d" % dealt, GameConfig.COL_FUNGAL_CRIMSON_HI, 1.15)
	if p == player1:
		camera.add_trauma(0.32, (p.global_position - source_pos).normalized())
		hud.trigger_damage_vignette()
		vfx.trigger_micro_hitstop(GameConfig.HITSTOP_PLAYER_HURT_SEC)

	if p.hp <= 0:
		if p.try_auto_revive():
			AudioManager.play_sfx("revive")
			vfx.spawn_explosion(p.global_position, 140.0, GameConfig.COL_AMBER_GOLD, Color.WHITE)
			hud.show_toast(Localization.tr_key("hud_revive_saved"), GameConfig.COL_AMBER_BRIGHT, 2.4)
			return
		if NetworkManager.is_coop_host() and is_instance_valid(player2):
			p.enter_downed()


func _step_coop_revive(dt: float, downed_p: PlayerActor, helper_p: PlayerActor) -> void:
	if not downed_p.downed or not helper_p.is_alive():
		return
	if downed_p.global_position.distance_squared_to(helper_p.global_position) <= GameConfig.COOP_REVIVE_RADIUS * GameConfig.COOP_REVIVE_RADIUS:
		downed_p.revive_progress += dt / GameConfig.COOP_REVIVE_DURATION
		if downed_p.revive_progress >= 1.0:
			downed_p.complete_revive()
			AudioManager.play_sfx("revive")
			vfx.spawn_ring(downed_p.global_position, 90.0, GameConfig.COL_STAT_POS, 5.0, 0.34)
	else:
		downed_p.revive_progress = maxf(0.0, downed_p.revive_progress - dt * 0.6)


func _step_powerups(dt: float, active_players: Array) -> void:
	_powerup_spawn_timer -= dt
	if _powerup_spawn_timer <= 0.0:
		_powerup_spawn_timer = randf_range(GameConfig.POWERUP_SPAWN_MIN, GameConfig.POWERUP_SPAWN_MAX)
		if powerups.size() < GameConfig.POWERUP_MAX_ON_MAP:
			var pool: Array[String] = ["stealth", "clone", "shield", "mega_bomb"]
			pool.erase(_last_powerup_kind)
			var kind: String = pool[randi() % pool.size()]
			_last_powerup_kind = kind
			var raw: Vector2 = Vector2(randf_range(GameConfig.ARENA_LEFT + 90.0, GameConfig.ARENA_RIGHT - 90.0), randf_range(GameConfig.ARENA_TOP + 90.0, GameConfig.ARENA_BOTTOM - 90.0))
			var safe: Vector2 = arena.get_safe_spawn_point(raw, 24.0, GameConfig.SAFE_SPAWN_CLEARANCE)
			var pu: PowerUpPickup = PowerUpPickup.new()
			world_entities_root.add_child(pu)
			pu.configure(safe, kind)
			powerups.append(pu)
			vfx.spawn_ring(safe, 42.0, pu.get_kind_color(), 3.2, 0.28)

	for i in range(powerups.size() - 1, -1, -1):
		var pu: PowerUpPickup = powerups[i]
		if not is_instance_valid(pu):
			powerups.remove_at(i)
			continue
		var picker: PlayerActor = pu.step_pickup(dt, active_players)
		if picker != null:
			_apply_powerup(pu, picker)
			pu.queue_free()
			powerups.remove_at(i)
		elif not pu.alive:
			pu.queue_free()
			powerups.remove_at(i)


func _apply_powerup(pu: PowerUpPickup, picker: PlayerActor) -> void:
	if pu.kind == "stealth":
		picker.activate_stealth()
		AudioManager.play_sfx("powerup")
		vfx.spawn_ring(picker.global_position, 56.0, GameConfig.COL_STEALTH_PURPLE, 4.0, 0.28)
	elif pu.kind == "shield":
		picker.activate_shield()
		AudioManager.play_sfx("powerup")
		vfx.spawn_ring(picker.global_position, 56.0, GameConfig.COL_SHIELD_BLUE, 4.0, 0.28)
	elif pu.kind == "clone":
		_spawn_battle_clone(picker)
		picker.clone_timer = GameConfig.POWERUP_CLONE_DURATION
		AudioManager.play_sfx("powerup")
		vfx.spawn_ring(picker.global_position, 58.0, GameConfig.COL_CLONE_CYAN, 4.0, 0.28)
	elif pu.kind == "mega_bomb":
		_trigger_mega_bomb(pu.global_position, picker)


func _spawn_battle_clone(owner_p: PlayerActor) -> void:
	for i in range(clones.size() - 1, -1, -1):
		if int(clones[i]["owner_id"]) == owner_p.player_id:
			if is_instance_valid(clones[i]["actor"]):
				clones[i]["actor"].queue_free()
			clones.remove_at(i)
	var ang: float = randf() * TAU
	var pos: Vector2 = arena.clamp_to_arena(owner_p.global_position + Vector2.from_angle(ang) * 58.0, 22.0)
	var clone_actor: PlayerActor = _create_player_actor(pos, owner_p.player_id, owner_p.variant, owner_p.hero_id, "", {}, true)
	clone_actor.level = owner_p.level
	clone_actor.upgrades = owner_p.upgrades.duplicate()
	clone_actor.relics = owner_p.relics.duplicate()
	clone_actor.cursed_deals = owner_p.cursed_deals.duplicate()
	for rig in owner_p.weapons:
		var nr: WeaponRig = clone_actor.add_weapon(rig.weapon_id, rig.tier)
		if nr != null and rig.evolved:
			nr.evolve_to(rig.evolution_id)
		if nr != null:
			_wire_weapon_rig(nr, clone_actor)
	clones.append({"actor": clone_actor, "owner_id": owner_p.player_id, "lifetime": GameConfig.POWERUP_CLONE_DURATION, "orbit_angle": ang})


func _step_clones(dt: float) -> void:
	for i in range(clones.size() - 1, -1, -1):
		var c: Dictionary = clones[i]
		var actor: PlayerActor = c["actor"]
		if not is_instance_valid(actor):
			clones.remove_at(i)
			continue
		c["lifetime"] = float(c["lifetime"]) - dt
		var owner_p: PlayerActor = player2 if (int(c["owner_id"]) == 2 and is_instance_valid(player2)) else player1
		if is_instance_valid(owner_p):
			owner_p.clone_timer = maxf(0.0, float(c["lifetime"]))
		if float(c["lifetime"]) <= 0.0:
			vfx.spawn_ring(actor.global_position, 36.0, GameConfig.COL_CLONE_CYAN, 3.0, 0.22)
			actor.queue_free()
			clones.remove_at(i)
			continue

		c["orbit_angle"] = float(c["orbit_angle"]) + dt * 1.45
		var anchor: Vector2 = owner_p.global_position if is_instance_valid(owner_p) else GameConfig.ARENA_CENTER
		var goal: Vector2 = anchor + Vector2.from_angle(float(c["orbit_angle"])) * 88.0
		var nearest: EnemyActor = _find_nearest_enemy(actor.global_position, 320.0)
		if nearest != null:
			var to_e: Vector2 = (nearest.global_position - actor.global_position).normalized()
			goal = nearest.global_position - to_e * 96.0
			if goal.distance_to(anchor) > 250.0:
				goal = anchor.lerp(goal, 0.55)
		var move_v: Vector2 = (goal - actor.global_position).limit_length(40.0) / 40.0
		actor.step_actor(dt, move_v)
		_step_actor_weapons(dt, actor)


func _trigger_mega_bomb(pos: Vector2, picker: PlayerActor) -> void:
	var rad: float = GameConfig.POWERUP_MEGA_BOMB_RADIUS
	var dmg: int = 150 + current_wave * 28
	if is_instance_valid(picker):
		picker.bomb_fx_timer = 2.2
	AudioManager.play_sfx("mega_bomb")
	AudioManager.vibrate_ms(65)
	camera.add_trauma(0.42)
	vfx.spawn_explosion(pos, rad, GameConfig.COL_BOMB_RED, GameConfig.COL_BOMB_GOLD)
	vfx.trigger_screen_shockwave(pos, camera, Color(1.0, 0.78, 0.35, 0.40), 1.05, 0.48)

	# Wipe enemy projectiles in blast zone
	for i in range(projectiles.size() - 1, -1, -1):
		var pr: ProjectileEntity = projectiles[i]
		if is_instance_valid(pr) and not pr.is_player and pos.distance_squared_to(pr.global_position) <= rad * rad:
			pr.alive = false
			pr.queue_free()
			projectiles.remove_at(i)

	# Obliterate bugs in blast radius
	for i in range(enemies.size() - 1, -1, -1):
		if i >= enemies.size():
			continue
		var e: EnemyActor = enemies[i]
		if is_instance_valid(e) and e.is_targetable():
			var reach: float = rad + e.radius
			if pos.distance_squared_to(e.global_position) <= reach * reach:
				_damage_enemy(e, dmg, (e.global_position - pos).normalized(), 360.0, picker, true, GameConfig.COL_BOMB_GOLD)


func _spawn_xp_gem(pos: Vector2, xp_val: int, sh_val: int, tier_str: String) -> void:
	var g: XpGem = XpGem.new()
	world_entities_root.add_child(g)
	g.configure(pos, xp_val, sh_val, tier_str)
	xp_gems.append(g)


func _step_gems_only(dt: float) -> void:
	var active_players: Array = _get_active_players()
	for i in range(xp_gems.size() - 1, -1, -1):
		var g: XpGem = xp_gems[i]
		if not is_instance_valid(g) or not g.alive:
			if is_instance_valid(g):
				g.queue_free()
			xp_gems.remove_at(i)
			continue
		var collector: PlayerActor = g.step_gem(dt, active_players, arena)
		if collector != null:
			var lvls: int = collector.add_xp_and_shards(g.xp_value, g.shard_value)
			AudioManager.play_sfx("shard_pickup", -5.0, 0.95, 1.25)
			if lvls > 0:
				AudioManager.play_sfx("level_up")
				vfx.spawn_ring(collector.global_position, 72.0, GameConfig.COL_AMBER_BRIGHT, 4.5, 0.32)
			# Rule-Breaker Relic: Lightning Magnet zaps nearest enemy when picking up shards!
			if collector.has_relic("lightning_magnet"):
				var zap_t: EnemyActor = _find_nearest_enemy(collector.global_position, 320.0)
				if zap_t != null:
					vfx.spawn_lightning_bolt(collector.global_position, zap_t.global_position)
					_damage_enemy(zap_t, maxi(12, roundi(16.0 * collector.get_ranged_damage_mult())), (zap_t.global_position - collector.global_position).normalized(), 80.0, collector, false, Color("#6be0ff"))
			g.queue_free()
			xp_gems.remove_at(i)


func _spawn_loot_chest(pos: Vector2, shards_rew: int, spores_rew: int) -> void:
	var safe: Vector2 = arena.get_safe_spawn_point(pos, 26.0, 48.0)
	var c: LootChest = LootChest.new()
	world_entities_root.add_child(c)
	c.configure(safe, shards_rew, spores_rew)
	loot_chests.append(c)


func _step_loot_chests(dt: float, active_players: Array) -> void:
	for i in range(loot_chests.size() - 1, -1, -1):
		var c: LootChest = loot_chests[i]
		if not is_instance_valid(c):
			loot_chests.remove_at(i)
			continue
		var picker: PlayerActor = c.step_chest(dt, active_players)
		if picker != null:
			picker.shards += c.shards_reward
			picker.hp = mini(picker.max_hp, picker.hp + roundi(float(picker.max_hp) * c.heal_fraction))
			run_chest_spores += c.spores_reward
			AudioManager.play_sfx("chest_open")
			vfx.spawn_explosion(c.global_position, 86.0, GameConfig.COL_AMBER_GOLD, Color.WHITE)
			hud.show_toast(Localization.tr_fmt("hud_loot_chest_fmt", [c.shards_reward, c.spores_reward]), GameConfig.COL_AMBER_BRIGHT, 2.6)
			c.queue_free()
			loot_chests.remove_at(i)


func _spawn_ground_zone(pos: Vector2, kind: String, rad: float, dmg: int, life: float) -> void:
	var z: GroundZone = GroundZone.new()
	world_entities_root.add_child(z)
	z.configure(pos, kind, rad, dmg, life)
	ground_zones.append(z)


func _step_ground_zones(dt: float, active_players: Array) -> void:
	for i in range(ground_zones.size() - 1, -1, -1):
		var z: GroundZone = ground_zones[i]
		if not is_instance_valid(z) or not z.alive:
			if is_instance_valid(z):
				z.queue_free()
			ground_zones.remove_at(i)
			continue
		var res: Dictionary = z.step_zone(dt)
		if bool(res["detonate_check"]):
			for e in enemies:
				if is_instance_valid(e) and e.is_targetable():
					if z.global_position.distance_squared_to(e.global_position) <= (z.radius * 0.72 + e.radius) * (z.radius * 0.72 + e.radius):
						vfx.spawn_explosion(z.global_position, z.radius * 1.45, GameConfig.COL_FUNGAL_CRIMSON_HI, GameConfig.COL_AMBER_BRIGHT)
						AudioManager.play_sfx("explosion", -2.0)
						for other in enemies:
							if is_instance_valid(other) and other.is_targetable():
								if z.global_position.distance_squared_to(other.global_position) <= (z.radius * 1.45 + other.radius) * (z.radius * 1.45 + other.radius):
									_damage_enemy(other, z.damage, (other.global_position - z.global_position).normalized(), 260.0, player1, false, GameConfig.COL_AMBER_BRIGHT)
						z.alive = false
						break
		elif bool(res["tick"]):
			if z.zone_kind == "enemy_acid":
				for p in active_players:
					if p.is_alive() and z.global_position.distance_squared_to(p.global_position) <= (z.radius + p.radius * 0.6) * (z.radius + p.radius * 0.6):
						_hit_player(p, z.damage, z.global_position)
			else:
				for e in enemies:
					if is_instance_valid(e) and e.is_targetable():
						if z.global_position.distance_squared_to(e.global_position) <= (z.radius + e.radius) * (z.radius + e.radius):
							_damage_enemy(e, z.damage, Vector2.ZERO, 20.0, player1, false, GameConfig.COL_VENOM_BRIGHT if z.zone_kind == "toxic_spore" else GameConfig.COL_EMBER_BRIGHT)


func _step_hazard_pool_ticks(dt: float, active_players: Array) -> void:
	if arena.hazard_pools.is_empty():
		return
	_pit_damage_timer -= dt
	if _pit_damage_timer > 0.0:
		return
	_pit_damage_timer = 0.48
	for p in active_players:
		if p.is_alive() and arena.is_point_in_hazard_pool(p.global_position) != null:
			_hit_player(p, 10, p.global_position)


# ==============================================================================
# SKY HAZARDS & RANDOM IN-WAVE EVENTS HANDLERS
# ==============================================================================
func _on_meteor_impacted(pos: Vector2, rad: float, dmg: int, is_fire: bool) -> void:
	AudioManager.play_sfx("meteor_impact")
	camera.add_trauma(0.22 if is_fire else 0.16)
	if is_fire:
		vfx.spawn_explosion(pos, rad * 1.12, GameConfig.COL_EMBER, GameConfig.COL_EMBER_BRIGHT)
	else:
		vfx.spawn_rock_shatter(pos, rad)
	for p in _get_active_players():
		if p.is_alive() and pos.distance_squared_to(p.global_position) <= (rad + p.radius * 0.55) * (rad + p.radius * 0.55):
			_hit_player(p, dmg, pos)
	for e in enemies:
		if is_instance_valid(e) and e.is_targetable():
			if pos.distance_squared_to(e.global_position) <= (rad + e.radius * 0.7) * (rad + e.radius * 0.7):
				_damage_enemy(e, roundi(float(dmg) * 0.75), (e.global_position - pos).normalized(), 210.0, player1)


func _on_beam_tick_hit(pos: Vector2, rad: float, dmg: int) -> void:
	for p in _get_active_players():
		if p.is_alive() and pos.distance_squared_to(p.global_position) <= (rad + p.radius * 0.55) * (rad + p.radius * 0.55):
			_hit_player(p, dmg, pos)
	for e in enemies:
		if is_instance_valid(e) and e.is_targetable():
			if pos.distance_squared_to(e.global_position) <= (rad + e.radius * 0.65) * (rad + e.radius * 0.65):
				_damage_enemy(e, maxi(6, roundi(float(dmg) * 0.7)), (e.global_position - pos).normalized(), 75.0, player1, false, GameConfig.COL_LASER_SCORCH)


func _on_random_event_started(kind: String) -> void:
	var key: String = "event_golden_swarm" if kind == "golden_swarm" else ("event_darkness" if kind == "darkness" else ("event_altar" if kind == "sacrifice_altar" else "event_crystal_rain"))
	hud.show_toast(Localization.tr_key(key), GameConfig.COL_AMBER_BRIGHT, 3.0)
	AudioManager.play_sfx("powerup")


func _on_golden_swarm_spawn(positions: Array) -> void:
	for pt in positions:
		_on_spawn_enemy("swarmer", pt, 1.0, 1.15, "", true)


func _on_altar_completed(p: PlayerActor, pos: Vector2) -> void:
	AudioManager.play_sfx("evolve")
	vfx.spawn_explosion(pos, 110.0, GameConfig.COL_FUNGAL_CRIMSON_HI, GameConfig.COL_AMBER_BRIGHT)
	hud.show_toast(Localization.tr_key("hud_altar_done"), GameConfig.COL_AMBER_BRIGHT, 2.8)


func _on_crystal_broken(pos: Vector2, sh: int, xp_v: int) -> void:
	AudioManager.play_sfx("hit_heavy")
	vfx.spawn_gpu_burst(pos, GameConfig.COL_AMBER_GOLD, 14, 70.0, 210.0, 0.40, true)
	_spawn_xp_gem(pos, xp_v, sh, "large")


func _on_darkness_toggled(active: bool) -> void:
	arena.set_darkness_mode(active)
	for p in _get_active_players():
		p.set_darkness_light(active)


# ==============================================================================
# WAVE CLEAR -> SHOP -> NEXT WAVE & GAME OVER
# ==============================================================================
func _on_wave_completed(wave_num: int) -> void:
	state = GameState.WAVE_CLEAR
	wave_clear_timer = GameConfig.WAVE_CLEAR_DELAY
	AudioManager.play_sfx("wave_clear")

	# Clear live hazards & remaining enemies cleanly
	for e in enemies:
		if is_instance_valid(e):
			vfx.spawn_death_burst(e.global_position, GameData.ENEMIES[e.archetype]["body_color"], e.radius, Vector2.UP)
			e.queue_free()
	enemies.clear()
	for pr in projectiles:
		if is_instance_valid(pr):
			pr.queue_free()
	projectiles.clear()
	hazard_director.clear_all()
	event_director.clear_wave_event()

	# Challenge & Danger progression checks!
	if not wave_took_damage:
		SaveManager.set_challenge_progress_max("ch_no_hit_wave", 1)
	if wave_num >= 5:
		SaveManager.set_challenge_progress_max("ch_survive_w5", 1)
		SaveManager.unlock_next_danger_if_eligible(wave_num, current_danger)
		if current_danger >= 3:
			SaveManager.set_challenge_progress_max("ch_danger_3", 1)
	if wave_num >= 10:
		SaveManager.set_challenge_progress_max("ch_survive_w10", 1)


func _open_shop_phase() -> void:
	state = GameState.SHOP
	AudioManager.combat_sfx_enabled = false
	AudioManager.set_bgm_mode("shop")
	touch_controls.visible = false
	touch_controls.reset_state()

	host_reroll_count = 0
	host_shop_ready = false
	host_shop_offers = GameData.roll_shop_offers(
		player1.get_serialized_weapons(), player1.upgrades, player1.relics, player1.cursed_deals,
		current_wave, float(player1.hp) / float(maxi(1, player1.max_hp))
	)
	if NetworkManager.is_coop_host() and is_instance_valid(player2):
		guest_reroll_count = 0
		guest_shop_ready = false
		guest_shop_offers = GameData.roll_shop_offers(
			player2.get_serialized_weapons(), player2.upgrades, player2.relics, player2.cursed_deals,
			current_wave, float(player2.hp) / float(maxi(1, player2.max_hp))
		)
		_sync_guest_shop()

	_refresh_local_shop_ui()


func _refresh_local_shop_ui() -> void:
	if NetworkManager.is_coop_guest():
		shop_modals.show_shop(guest_remote_shop_data)
		return
	var is_coop: bool = NetworkManager.is_coop_host() and is_instance_valid(player2)
	var reroll_cost: int = 10 + host_reroll_count * 6 + current_wave * 2
	shop_modals.show_shop({
		"shards": player1.shards,
		"next_wave": current_wave + 1,
		"owned_weapons": player1.get_serialized_weapons(),
		"offers": host_shop_offers,
		"reroll_cost": reroll_cost,
		"is_coop": is_coop,
		"local_ready": host_shop_ready,
		"friend_ready": guest_shop_ready,
	})


func _sync_guest_shop() -> void:
	if not NetworkManager.is_coop_host() or not is_instance_valid(player2):
		return
	var reroll_cost: int = 10 + guest_reroll_count * 6 + current_wave * 2
	NetworkManager.send_shop_sync({
		"shards": player2.shards,
		"next_wave": current_wave + 1,
		"owned_weapons": player2.get_serialized_weapons(),
		"offers": guest_shop_offers,
		"reroll_cost": reroll_cost,
		"is_coop": true,
		"local_ready": guest_shop_ready,
		"friend_ready": host_shop_ready,
	})


func _on_buy_offer(offer_id: String) -> void:
	if NetworkManager.is_coop_guest():
		NetworkManager.send_shop_action({"act": "buy", "offer_id": offer_id})
		return
	_execute_buy_offer(player1, host_shop_offers, offer_id)
	_refresh_local_shop_ui()


func _execute_buy_offer(actor: PlayerActor, offers: Array[Dictionary], offer_id: String) -> void:
	for off in offers:
		if str(off["offer_id"]) == offer_id and not bool(off["purchased"]):
			var cost: int = int(off["cost"])
			if actor.shards < cost:
				return
			var kind: String = str(off["kind"])
			var item_id: String = str(off["item_id"])
			if kind == "weapon":
				var res: String = actor.acquire_weapon(item_id, int(off["tier"]))
				if res == "full":
					return
				for rig in actor.weapons:
					_wire_weapon_rig(rig, actor)
			elif kind == "upgrade":
				actor.apply_upgrade(item_id)
			elif kind == "relic":
				actor.apply_relic(item_id)
			elif kind == "cursed":
				actor.apply_cursed_deal(item_id)
				SaveManager.add_challenge_progress("ch_cursed_3", 1)
			actor.shards -= cost
			off["purchased"] = true
			AudioManager.play_sfx("ui_buy")
			return


func _on_sell_weapon(uid: int) -> void:
	if NetworkManager.is_coop_guest():
		NetworkManager.send_shop_action({"act": "sell", "uid": uid})
		return
	var refund: int = player1.sell_weapon(uid)
	if refund > 0:
		player1.shards += refund
		AudioManager.play_sfx("ui_buy")
		_refresh_local_shop_ui()


func _on_reroll_shop() -> void:
	if NetworkManager.is_coop_guest():
		NetworkManager.send_shop_action({"act": "reroll"})
		return
	var cost: int = 10 + host_reroll_count * 6 + current_wave * 2
	if player1.shards < cost:
		return
	player1.shards -= cost
	host_reroll_count += 1
	host_shop_offers = GameData.roll_shop_offers(player1.get_serialized_weapons(), player1.upgrades, player1.relics, player1.cursed_deals, current_wave, float(player1.hp) / float(maxi(1, player1.max_hp)))
	_refresh_local_shop_ui()


func _on_shop_next_or_ready() -> void:
	if NetworkManager.is_coop_guest():
		NetworkManager.send_shop_action({"act": "ready"})
		return
	if NetworkManager.is_coop_host() and is_instance_valid(player2):
		host_shop_ready = not host_shop_ready
		if host_shop_ready and guest_shop_ready:
			shop_modals.hide_all()
			touch_controls.visible = true
			_begin_wave(current_wave + 1)
		else:
			_refresh_local_shop_ui()
			_sync_guest_shop()
	else:
		shop_modals.hide_all()
		touch_controls.visible = true
		_begin_wave(current_wave + 1)


func _trigger_game_over() -> void:
	state = GameState.GAMEOVER
	AudioManager.combat_sfx_enabled = false
	touch_controls.visible = false
	touch_controls.reset_state()
	AudioManager.play_sfx("gameover")
	AudioManager.set_bgm_mode("menu")

	var cursed_m: float = 1.60 if (is_instance_valid(player1) and player1.has_cursed("greedy_abyss")) else 1.0
	var earned: int = GameData.calculate_run_golden_spores(current_wave, kills, elites_defeated, run_chest_spores, current_danger, cursed_m)
	SaveManager.add_golden_spores(earned)
	var stats: Dictionary = {
		"wave": current_wave,
		"time_survived": roundi(run_time_survived),
		"kills": kills,
		"elites": elites_defeated,
		"spores_earned": earned,
		"spores_total": int(SaveManager.meta["golden_spores"]),
		"is_guest": false,
	}
	if NetworkManager.is_coop_host():
		NetworkManager.send_net_event({"t": "gameover", "stats": stats})
	shop_modals.show_game_over(stats)


# ==============================================================================
# PAUSE & RETURN TO MENU
# ==============================================================================
func _toggle_pause() -> void:
	if state == GameState.PLAYING:
		state = GameState.PAUSED
		AudioManager.combat_sfx_enabled = false
		touch_controls.reset_state()
		AudioManager.set_bgm_mode("menu")
		shop_modals.show_pause()
	elif state == GameState.PAUSED:
		_resume_game()


func _resume_game() -> void:
	if state != GameState.PAUSED:
		return
	state = GameState.PLAYING
	AudioManager.combat_sfx_enabled = true
	shop_modals.hide_all()
	menu_screens.hide_all()
	var is_ch: bool = bool(wave_director.wave_def.get("is_challenge", false))
	AudioManager.set_bgm_mode("challenge" if is_ch else "combat")


func _return_to_main_menu() -> void:
	NetworkManager.disconnect_all(true)
	_enter_menu_attract_mode()


# ==============================================================================
# LOCAL WI-FI CO-OP HOST/GUEST SYNC (Prediction + Interpolation)
# ==============================================================================
func _send_host_snapshot() -> void:
	var e_list: Array = []
	for e in enemies:
		if is_instance_valid(e) and e.alive:
			e_list.append([e.enemy_uid, e.archetype, roundi(e.global_position.x), roundi(e.global_position.y), e.hp, e.max_hp, e.elite_kind, e.facing_sign, e.state])

	var snap: Dictionary = {
		"w": current_wave,
		"tr": snappedf(wave_director.time_remaining, 0.1),
		"k": kills,
		"p1": [roundi(player1.global_position.x), roundi(player1.global_position.y), player1.hp, player1.max_hp, player1.downed, player1.revive_progress, player1.facing_sign] if is_instance_valid(player1) else [],
		"p2": [roundi(player2.global_position.x), roundi(player2.global_position.y), player2.hp, player2.max_hp, player2.shards, player2.level, player2.xp, player2.xp_to_next, player2.downed, player2.revive_progress, player2.stealth_timer, player2.shield_timer, player2.shield_hits, player2.clone_timer] if is_instance_valid(player2) else [],
		"e": e_list,
	}
	NetworkManager.send_world_snapshot(snap)


func _step_guest_client(dt: float) -> void:
	var mv: Vector2 = touch_controls.get_combined_move_vector()
	# Smooth Client-Side Prediction for Guest's own Player 2!
	if is_instance_valid(player2):
		player2.step_actor(dt, mv)
		player2.global_position = player2.global_position.lerp(_interp_p2, 1.0 - exp(-9.0 * dt))
		touch_controls.set_dash_ratio(player2.get_dash_cooldown_ratio())
		camera.set_follow_target(player2.global_position)

	if is_instance_valid(player1):
		player1.global_position = player1.global_position.lerp(_interp_p1, 1.0 - exp(-15.0 * dt))
		player1.update_weapon_slots(dt, false)
		player1.queue_redraw()

	for uid in _interp_enemies.keys():
		var rec: Dictionary = _interp_enemies[uid]
		var node: EnemyActor = rec["node"]
		if is_instance_valid(node):
			node.global_position = node.global_position.lerp(rec["pos"], 1.0 - exp(-16.0 * dt))
			node._update_visual_nodes()
			node.queue_redraw()

	_net_input_timer -= dt
	if _net_input_timer <= 0.0:
		_net_input_timer = 0.04
		NetworkManager.send_guest_input({"mx": snappedf(mv.x, 0.02), "my": snappedf(mv.y, 0.02), "dash": false})

	hud.update_hud(dt, player2, player1, current_wave, (current_wave >= 5 and current_wave % 5 == 0), wave_director.time_remaining, kills, camera)


func _on_host_guest_input_received(data: Dictionary) -> void:
	_guest_input_move = Vector2(float(data.get("mx", 0.0)), float(data.get("my", 0.0))).limit_length(1.0)
	if bool(data.get("dash", false)):
		_guest_input_dash = true


func _on_guest_snapshot_received(snap: Dictionary) -> void:
	if state != GameState.PLAYING:
		return
	current_wave = int(snap.get("w", current_wave))
	wave_director.time_remaining = float(snap.get("tr", 0.0))
	kills = int(snap.get("k", 0))

	var p1d: Array = snap.get("p1", [])
	if p1d.size() >= 7 and is_instance_valid(player1):
		_interp_p1 = Vector2(float(p1d[0]), float(p1d[1]))
		player1.hp = int(p1d[2])
		player1.max_hp = int(p1d[3])
		player1.downed = bool(p1d[4])
		player1.revive_progress = float(p1d[5])
		player1.facing_sign = float(p1d[6])

	var p2d: Array = snap.get("p2", [])
	if p2d.size() >= 14 and is_instance_valid(player2):
		_interp_p2 = Vector2(float(p2d[0]), float(p2d[1]))
		player2.hp = int(p2d[2])
		player2.max_hp = int(p2d[3])
		player2.shards = int(p2d[4])
		player2.level = int(p2d[5])
		player2.xp = int(p2d[6])
		player2.xp_to_next = int(p2d[7])
		player2.downed = bool(p2d[8])
		player2.revive_progress = float(p2d[9])
		player2.stealth_timer = float(p2d[10])
		player2.shield_timer = float(p2d[11])
		player2.shield_hits = int(p2d[12])
		player2.clone_timer = float(p2d[13])

	var seen: Dictionary = {}
	for ed in snap.get("e", []):
		var uid: int = int(ed[0])
		seen[uid] = true
		var tpos: Vector2 = Vector2(float(ed[2]), float(ed[3]))
		if not _interp_enemies.has(uid):
			var en: EnemyActor = EnemyActor.new()
			world_entities_root.add_child(en)
			en.configure(uid, str(ed[1]), tpos, 1.0, 1.0, current_wave, str(ed[6]), false)
			_interp_enemies[uid] = {"node": en, "pos": tpos}
		var rec: Dictionary = _interp_enemies[uid]
		rec["pos"] = tpos
		var node: EnemyActor = rec["node"]
		if is_instance_valid(node):
			node.hp = int(ed[4])
			node.max_hp = int(ed[5])
			node.facing_sign = float(ed[7])
			node.state = str(ed[8])

	for uid in _interp_enemies.keys():
		if not seen.has(uid):
			var node: EnemyActor = _interp_enemies[uid]["node"]
			if is_instance_valid(node):
				vfx.spawn_death_burst(node.global_position, GameData.ENEMIES[node.archetype]["body_color"], node.radius, Vector2.UP)
				node.queue_free()
			_interp_enemies.erase(uid)


func _on_guest_net_event_received(ev: Dictionary) -> void:
	var t: String = str(ev.get("t", ""))
	if t == "wave_start":
		state = GameState.PLAYING
		AudioManager.combat_sfx_enabled = true
		shop_modals.hide_all()
		touch_controls.visible = true
		current_wave = int(ev.get("wave", 1))
		arena.configure_for_wave(current_wave, str(ev.get("layout", "open")), str(ev.get("biome", "fungal")))
		AudioManager.set_bgm_mode("combat")
	elif t == "gameover":
		state = GameState.GAMEOVER
		AudioManager.combat_sfx_enabled = false
		touch_controls.visible = false
		var st: Dictionary = (ev.get("stats", {}) as Dictionary).duplicate()
		st["is_guest"] = true
		SaveManager.add_golden_spores(int(st.get("spores_earned", 0)))
		st["spores_total"] = int(SaveManager.meta["golden_spores"])
		shop_modals.show_game_over(st)


func _on_guest_shop_sync_received(shop_data: Dictionary) -> void:
	state = GameState.SHOP
	AudioManager.combat_sfx_enabled = false
	touch_controls.visible = false
	AudioManager.set_bgm_mode("shop")
	guest_remote_shop_data = shop_data
	shop_modals.show_shop(shop_data)


func _on_host_shop_action_received(action: Dictionary) -> void:
	if not NetworkManager.is_coop_host() or not is_instance_valid(player2) or state != GameState.SHOP:
		return
	var act: String = str(action.get("act", ""))
	if act == "buy":
		_execute_buy_offer(player2, guest_shop_offers, str(action.get("offer_id", "")))
	elif act == "sell":
		var ref: int = player2.sell_weapon(int(action.get("uid", -1)))
		player2.shards += ref
	elif act == "reroll":
		var cost: int = 10 + guest_reroll_count * 6 + current_wave * 2
		if player2.shards >= cost:
			player2.shards -= cost
			guest_reroll_count += 1
			guest_shop_offers = GameData.roll_shop_offers(player2.get_serialized_weapons(), player2.upgrades, player2.relics, player2.cursed_deals, current_wave, float(player2.hp) / float(maxi(1, player2.max_hp)))
	elif act == "ready":
		guest_shop_ready = not guest_shop_ready
		if host_shop_ready and guest_shop_ready:
			shop_modals.hide_all()
			touch_controls.visible = true
			_begin_wave(current_wave + 1)
			return
	_refresh_local_shop_ui()
	_sync_guest_shop()


func _on_peer_disconnected() -> void:
	if state == GameState.PLAYING or state == GameState.SHOP:
		state = GameState.PAUSED
		AudioManager.combat_sfx_enabled = false
		shop_modals.show_coop_disconnect()


func _continue_solo_after_disconnect() -> void:
	NetworkManager.disconnect_all(true)
	if is_instance_valid(player2):
		player2.queue_free()
		player2 = null
	shop_modals.hide_all()
	state = GameState.PLAYING
	AudioManager.combat_sfx_enabled = true
	touch_controls.visible = true
