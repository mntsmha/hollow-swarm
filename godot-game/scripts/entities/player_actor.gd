class_name PlayerActor
extends CharacterBody2D

signal weapon_evolved(evolution_id: String, weapon_rig: WeaponRig)
signal step_dust_requested(pos: Vector2, dir: Vector2)
signal dash_started(player: PlayerActor, dir: Vector2)

var player_id: int = 1 # 1 = host / solo, 2 = guest
var variant: String = "host" # "host" or "guest"
var is_clone: bool = false
var hero_id: String = "classic"
var radius: float = GameConfig.PLAYER_RADIUS

var hp: int = GameConfig.PLAYER_BASE_HP
var max_hp: int = GameConfig.PLAYER_BASE_HP
var invuln_timer: float = 0.0
var hit_flash_timer: float = 0.0

# Meta & Run progression
var meta_damage_mult: float = 1.0
var meta_speed_mult: float = 1.0
var meta_dash_cd_mult: float = 1.0
var revives_remaining: int = 0

var xp: int = 0
var xp_to_next: int = GameConfig.PLAYER_BASE_XP_TO_LEVEL
var level: int = 1
var shards: int = 0

# Upgrades, Rule-Breaker Relics, Cursed Deals
var upgrades: Dictionary = {} # upgrade_id -> stacks
var relics: Array[String] = []
var cursed_deals: Array[String] = []

# Fortress Stance & Perfect Dodge Combo
var still_timer: float = 0.0
var fortress_ratio: float = 0.0
var perfect_dodge_window: float = 0.0
var perfect_dodge_cooldown: float = 0.0
var perfect_dodge_combo: int = 0
var combo_decay_timer: float = 0.0
var fury_buff_timer: float = 0.0

# Power-ups (Stealth exact original mechanic!)
var stealth_timer: float = 0.0
var shield_timer: float = 0.0
var shield_hits: int = 0
var clone_timer: float = 0.0
var bomb_fx_timer: float = 0.0

# Co-op Downed / Revive
var downed: bool = false
var revive_progress: float = 0.0

# Locomotion & Procedural Cartoon Legs Animation
var facing_sign: float = 1.0
var facing_angle: float = 0.0
var look_angle: float = 0.0
var walk_phase: float = 0.0
var stride_amount: float = 0.0
var is_moving: bool = false
var _step_dust_timer: float = 0.0
var _anim_time: float = 0.0
var _prev_step_index: int = 0
var _move_tilt: float = 0.0

# Dash
var is_dashing: bool = false
var dash_timer: float = 0.0
var dash_cooldown_timer: float = 0.0
var dash_dir: Vector2 = Vector2.RIGHT
var dash_trail_timer: float = 0.0

# Weapons
var weapons: Array[WeaponRig] = []
var _next_weapon_uid: int = 1

# Visual nodes & Squash-Stretch Tween
var _body_pivot: Node2D
var _hero_sprite: Sprite2D
var _hero_shader_mat: ShaderMaterial
var _light: PointLight2D
var _squash_scale: Vector2 = Vector2.ONE
var _squash_tween: Tween = null
var _weapons_root: Node2D

static var _hero_textures: Dictionary = {}
static var _hit_shader: Shader = null
static var _light_tex: Texture2D = null


func configure(start_pos: Vector2, p_id: int, p_variant: String, p_hero_id: String, starter_weapon: String, meta_bonuses: Dictionary, p_is_clone: bool = false) -> void:
	global_position = start_pos
	player_id = p_id
	variant = p_variant
	hero_id = p_hero_id if GameData.HEROES.has(p_hero_id) else "classic"
	is_clone = p_is_clone
	z_index = 10

	collision_layer = GameConfig.LAYER_PLAYERS if not is_clone else 0
	collision_mask = GameConfig.LAYER_WALLS
	motion_mode = CharacterBody2D.MOTION_MODE_FLOATING

	if get_child_count() == 0:
		var shape_node: CollisionShape2D = CollisionShape2D.new()
		var circle: CircleShape2D = CircleShape2D.new()
		circle.radius = radius
		shape_node.shape = circle
		add_child(shape_node)

		_body_pivot = Node2D.new()
		add_child(_body_pivot)

		_hero_sprite = Sprite2D.new()
		_body_pivot.add_child(_hero_sprite)

		_weapons_root = Node2D.new()
		_weapons_root.top_level = true
		_weapons_root.z_index = 11
		add_child(_weapons_root)

		_setup_light()

	meta_damage_mult = float(meta_bonuses.get("damage_mult", 1.0))
	meta_speed_mult = float(meta_bonuses.get("move_speed_mult", 1.0))
	meta_dash_cd_mult = float(meta_bonuses.get("dash_cd_mult", 1.0))
	revives_remaining = int(meta_bonuses.get("extra_revives", 0)) if not is_clone else 0
	shards = int(meta_bonuses.get("starting_shards", 0)) if not is_clone else 0

	var hero_def: Dictionary = GameData.HEROES[hero_id]
	max_hp = maxi(50, GameConfig.PLAYER_BASE_HP + int(hero_def["max_hp_bonus"]) + int(meta_bonuses.get("max_hp_bonus", 0)))
	hp = max_hp

	_setup_hero_sprite()
	clear_weapons()
	if starter_weapon != "":
		add_weapon(starter_weapon, 1)
	update_weapon_slots(0.0, true)
	queue_redraw()


func _setup_hero_sprite() -> void:
	if _hit_shader == null:
		_hit_shader = load("res://shaders/hit_flash.gdshader") as Shader
	if _hero_shader_mat == null:
		_hero_shader_mat = ShaderMaterial.new()
		_hero_shader_mat.shader = _hit_shader
		_hero_sprite.material = _hero_shader_mat

	var def: Dictionary = GameData.HEROES[hero_id]
	var spr_path: String = str(def["sprite"])
	if spr_path != "":
		if not _hero_textures.has(spr_path):
			_hero_textures[spr_path] = load(spr_path)
		var tex: Texture2D = _hero_textures[spr_path] as Texture2D
		_hero_sprite.texture = tex
		_hero_sprite.visible = true
		if tex != null:
			var sz: Vector2 = tex.get_size()
			var sc: float = 72.0 / maxf(1.0, maxf(sz.x, sz.y))
			_hero_sprite.scale = Vector2(sc, sc)
		_hero_sprite.position = Vector2(0.0, -11.0)
	else:
		_hero_sprite.visible = false

	_hero_shader_mat.set_shader_parameter("mix_amount", 0.48)
	if is_clone:
		_hero_shader_mat.set_shader_parameter("tint_color", GameConfig.COL_CLONE_CYAN)
		_hero_shader_mat.set_shader_parameter("tint_strength", 0.58)
	elif variant == "guest":
		_hero_shader_mat.set_shader_parameter("tint_color", GameConfig.COL_P2_CAP_HI)
		_hero_shader_mat.set_shader_parameter("tint_strength", 0.28)
	else:
		_hero_shader_mat.set_shader_parameter("tint_strength", 0.0)


func _setup_light() -> void:
	if _light_tex == null:
		var gtex: GradientTexture2D = GradientTexture2D.new()
		gtex.width = 256
		gtex.height = 256
		gtex.fill = GradientTexture2D.FILL_RADIAL
		gtex.fill_from = Vector2(0.5, 0.5)
		gtex.fill_to = Vector2(0.5, 0.0)
		var grad: Gradient = Gradient.new()
		grad.offsets = PackedFloat32Array([0.0, 0.55, 1.0])
		grad.colors = PackedColorArray([Color(1, 0.96, 0.85, 1.0), Color(1, 0.88, 0.72, 0.55), Color(1, 0.8, 0.6, 0.0)])
		gtex.gradient = grad
		_light_tex = gtex
	_light = PointLight2D.new()
	_light.texture = _light_tex
	_light.texture_scale = 2.15
	_light.color = Color("#ffe7b8") if variant == "host" else Color("#7ce8ff")
	_light.energy = 0.0
	add_child(_light)


func set_darkness_light(enabled: bool) -> void:
	if _light != null:
		_light.energy = 1.45 if enabled else 0.0


func trigger_squash(target_scale: Vector2, duration: float = 0.16) -> void:
	if _squash_tween != null and _squash_tween.is_valid():
		_squash_tween.kill()
	_squash_scale = target_scale
	_squash_tween = create_tween()
	_squash_tween.tween_property(self, "_squash_scale", Vector2.ONE, duration).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)


# --- Stat Getters (Hero + Meta + Upgrades + Relics + Cursed Deals + Fortress + Combo) ---

func get_upgrade_stacks(up_id: String) -> int:
	return int(upgrades.get(up_id, 0))


func has_relic(relic_id: String) -> bool:
	return relics.has(relic_id)


func has_cursed(cursed_id: String) -> bool:
	return cursed_deals.has(cursed_id)


func get_attack_speed_mult() -> float:
	var atk: float = float(get_upgrade_stacks("attack_speed")) * 0.15
	var reach: float = float(get_upgrade_stacks("reach_boost")) * 0.10
	var all_d: float = float(get_upgrade_stacks("all_damage")) * 0.05
	var lvl_b: float = float(level - 1) * 0.04
	var fortress_b: float = fortress_ratio * 0.40 if has_relic("fortress") else 0.0
	var cursed_b: float = 0.45 if has_cursed("blood_pact") else 0.0
	var fury_b: float = 0.28 if fury_buff_timer > 0.0 else 0.0
	return maxf(0.55, 1.0 + atk + reach - all_d + lvl_b + fortress_b + cursed_b + fury_b)


func get_melee_damage_mult() -> float:
	var mp: float = float(get_upgrade_stacks("melee_power")) * 0.25
	var ad: float = float(get_upgrade_stacks("all_damage")) * 0.20
	var lvl: float = 1.0 + float(level - 1) * 0.08
	var cursed_m: float = (0.55 if has_cursed("glass_fang") else 0.0) + (0.25 if has_cursed("frenzy_spores") else 0.0)
	var combo_m: float = float(mini(perfect_dodge_combo, 6)) * 0.10
	var fury_m: float = 0.30 if fury_buff_timer > 0.0 else 0.0
	return (1.0 + mp + ad + cursed_m + combo_m + fury_m) * lvl * meta_damage_mult


func get_ranged_damage_mult() -> float:
	var rp: float = float(get_upgrade_stacks("ranged_power")) * 0.25
	var ad: float = float(get_upgrade_stacks("all_damage")) * 0.20
	var lvl: float = 1.0 + float(level - 1) * 0.08
	var cursed_m: float = 0.55 if has_cursed("glass_fang") else 0.0
	var combo_m: float = float(mini(perfect_dodge_combo, 6)) * 0.10
	var fury_m: float = 0.30 if fury_buff_timer > 0.0 else 0.0
	return (1.0 + rp + ad + cursed_m + combo_m + fury_m) * lvl * meta_damage_mult


func get_crit_chance() -> float:
	var base: float = 0.08
	if has_cursed("glass_fang"):
		base += 0.15
	if has_cursed("volatile_core"):
		base += 0.35
	base += float(mini(perfect_dodge_combo, 6)) * 0.08
	return clampf(base, 0.0, 0.85)


func get_range_mult() -> float:
	return 1.0 + float(get_upgrade_stacks("reach_boost")) * 0.15


func get_bonus_pierce() -> int:
	return get_upgrade_stacks("piercing_shots")


func get_projectile_speed_mult() -> float:
	return 1.0 + float(get_upgrade_stacks("piercing_shots")) * 0.12


func get_move_speed() -> float:
	var hero_def: Dictionary = GameData.HEROES[hero_id]
	var swift: float = float(get_upgrade_stacks("swift_legs")) * 0.14
	var heavy: float = float(get_upgrade_stacks("melee_power")) * 0.04
	var cursed_pen: float = 0.18 if has_cursed("titan_shell") else 0.0
	var lvl_b: float = minf(0.20, float(level - 1) * 0.025)
	return GameConfig.PLAYER_MOVE_SPEED * float(hero_def["move_speed_mult"]) * meta_speed_mult * maxf(0.68, 1.0 + swift - heavy - cursed_pen + lvl_b)


func get_dash_cooldown_duration() -> float:
	var hero_def: Dictionary = GameData.HEROES[hero_id]
	var swift: int = get_upgrade_stacks("swift_legs")
	var cursed_cd: float = 0.60 if has_cursed("frenzy_spores") else 1.0
	return maxf(0.32, GameConfig.PLAYER_DASH_COOLDOWN * float(hero_def["dash_cooldown_mult"]) * meta_dash_cd_mult * pow(0.85, float(swift)) * cursed_cd)


func get_dash_cooldown_ratio() -> float:
	if dash_cooldown_timer <= 0.0:
		return 1.0
	return clampf(1.0 - dash_cooldown_timer / maxf(0.01, get_dash_cooldown_duration()), 0.0, 1.0)


func get_magnet_radius() -> float:
	return GameConfig.PLAYER_BASE_MAGNET_RADIUS * (1.0 + float(get_upgrade_stacks("shard_magnet")) * 0.50)


func get_xp_and_shard_mult() -> float:
	var base: float = 1.0 + float(get_upgrade_stacks("shard_magnet")) * 0.20
	if has_cursed("greedy_abyss"):
		base += 0.60
	return base


func get_damage_resist() -> float:
	var hero_def: Dictionary = GameData.HEROES[hero_id]
	var resist: float = float(hero_def["damage_resist"])
	if has_relic("fortress"):
		resist += fortress_ratio * 0.35
	if has_cursed("titan_shell"):
		resist += 0.20
	if has_cursed("blood_pact"):
		resist -= 0.25
	return clampf(resist, -0.35, 0.72)


func get_weapon_damage(rig: WeaponRig) -> int:
	var def: Dictionary = GameData.WEAPONS[rig.weapon_id]
	var base: float = float(GameData.get_weapon_tier_damage(rig.weapon_id, rig.tier, rig.evolved))
	var mult: float = get_melee_damage_mult() if str(def["kind"]) == "melee" else get_ranged_damage_mult()
	return maxi(1, roundi(base * mult))


func get_weapon_cooldown(rig: WeaponRig) -> float:
	var base: float = GameData.get_weapon_tier_cooldown(rig.weapon_id, rig.tier, rig.evolved)
	return maxf(0.11, base / get_attack_speed_mult())


func get_weapon_range(rig: WeaponRig) -> float:
	var def: Dictionary = GameData.WEAPONS[rig.weapon_id]
	var r: float = float(def["range"]) * get_range_mult()
	if rig.evolved and GameData.EVOLUTIONS.has(rig.evolution_id):
		r *= float(GameData.EVOLUTIONS[rig.evolution_id]["range_mult"])
	return r


func is_alive() -> bool:
	return not downed and hp > 0


func is_invulnerable() -> bool:
	return invuln_timer > 0.0 or downed


func is_stealthed() -> bool:
	return stealth_timer > 0.0 and not downed


func has_shield() -> bool:
	return shield_timer > 0.0 and shield_hits > 0 and not downed


func activate_stealth() -> void:
	stealth_timer = GameConfig.POWERUP_STEALTH_DURATION


func activate_shield() -> void:
	shield_timer = GameConfig.POWERUP_SHIELD_DURATION
	shield_hits = GameConfig.POWERUP_SHIELD_HITS


func try_block_with_shield() -> bool:
	if not has_shield() or invuln_timer > 0.0:
		return false
	shield_hits = maxi(0, shield_hits - 1)
	if shield_hits <= 0:
		shield_timer = 0.0
	invuln_timer = 0.36
	trigger_squash(Vector2(1.22, 0.82), 0.14)
	return true


func register_perfect_dodge() -> int:
	perfect_dodge_combo += 1
	combo_decay_timer = GameConfig.PERFECT_DODGE_COMBO_WINDOW
	perfect_dodge_window = 0.0
	perfect_dodge_cooldown = GameConfig.PERFECT_DODGE_COOLDOWN
	trigger_squash(Vector2(1.26, 0.78), 0.20)
	return perfect_dodge_combo


func take_damage(amount: int) -> int:
	if invuln_timer > 0.0 or downed or hp <= 0 or is_clone:
		return 0
	var resist: float = get_damage_resist()
	var reduced: int = maxi(1, roundi(float(amount) * (1.0 - resist)))
	hp = maxi(0, hp - reduced)
	invuln_timer = GameConfig.PLAYER_POST_HIT_INVULN
	hit_flash_timer = GameConfig.HIT_FLASH_DURATION
	trigger_squash(Vector2(1.28, 0.74), 0.16)
	return reduced


func try_auto_revive() -> bool:
	if revives_remaining <= 0:
		return false
	revives_remaining -= 1
	downed = false
	hp = maxi(1, roundi(float(max_hp) * 0.50))
	invuln_timer = 1.9
	hit_flash_timer = 0.16
	trigger_squash(Vector2(0.75, 1.32), 0.25)
	return true


func enter_downed() -> void:
	hp = 0
	downed = true
	revive_progress = 0.0
	velocity = Vector2.ZERO
	is_dashing = false
	stealth_timer = 0.0
	shield_timer = 0.0
	shield_hits = 0


func complete_revive() -> void:
	downed = false
	revive_progress = 0.0
	hp = maxi(1, roundi(float(max_hp) * GameConfig.COOP_REVIVE_HP_FRACTION))
	invuln_timer = 1.6
	hit_flash_timer = 0.14
	trigger_squash(Vector2(0.8, 1.25), 0.2)


func add_xp_and_shards(raw_xp: int, raw_shards: int) -> int:
	var mult: float = get_xp_and_shard_mult()
	var gained_xp: int = maxi(1, roundi(float(raw_xp) * mult))
	var gained_shards: int = maxi(1, roundi(float(raw_shards) * mult)) if raw_shards > 0 else 0
	shards += gained_shards
	xp += gained_xp
	var gained_levels: int = 0
	while xp >= xp_to_next:
		xp -= xp_to_next
		level += 1
		gained_levels += 1
		xp_to_next = roundi(float(GameConfig.PLAYER_BASE_XP_TO_LEVEL) * pow(GameConfig.PLAYER_XP_LEVEL_GROWTH, float(level - 1)))
		max_hp += 8
		if not downed:
			hp = mini(max_hp, hp + 18)
		trigger_squash(Vector2(0.82, 1.26), 0.22)
	return gained_levels


# --- Weapons, Upgrades, Relics, Cursed Deals & Legendary Evolutions ---

func clear_weapons() -> void:
	for rig in weapons:
		if is_instance_valid(rig):
			rig.queue_free()
	weapons.clear()


func add_weapon(weapon_id: String, tier: int = 1) -> WeaponRig:
	if weapons.size() >= GameConfig.PLAYER_MAX_WEAPONS:
		return null
	var rig: WeaponRig = WeaponRig.new()
	_weapons_root.add_child(rig)
	rig.configure(_next_weapon_uid, weapon_id, tier, global_position)
	_next_weapon_uid += 1
	weapons.append(rig)
	update_weapon_slots(0.0, true)
	check_evolutions()
	return rig


func find_merge_target(weapon_id: String, tier: int) -> WeaponRig:
	if tier >= 4:
		return null
	for rig in weapons:
		if rig.weapon_id == weapon_id and rig.tier == tier:
			return rig
	return null


func acquire_weapon(weapon_id: String, tier: int) -> String:
	if weapons.size() < GameConfig.PLAYER_MAX_WEAPONS:
		add_weapon(weapon_id, tier)
		return "added"
	var target: WeaponRig = find_merge_target(weapon_id, tier)
	if target != null and target.tier < 4:
		target.tier += 1
		target._refresh_visuals()
		check_evolutions()
		return "merged"
	return "full"


func sell_weapon(uid: int) -> int:
	if weapons.size() <= 1:
		return 0
	for i in range(weapons.size()):
		if weapons[i].uid == uid:
			var rig: WeaponRig = weapons[i]
			var def: Dictionary = GameData.WEAPONS[rig.weapon_id]
			var refund: int = maxi(8, roundi(float(def["base_cost"]) * float(rig.tier) * 0.45))
			weapons.remove_at(i)
			rig.queue_free()
			update_weapon_slots(0.0, true)
			return refund
	return 0


func apply_upgrade(up_id: String) -> void:
	upgrades[up_id] = get_upgrade_stacks(up_id) + 1
	if up_id == "max_hp":
		max_hp += 20
		hp = mini(max_hp, hp + 20)
	elif up_id == "ranged_power":
		max_hp = maxi(40, max_hp - 5)
		hp = mini(max_hp, hp)
	elif up_id == "heal_potion":
		max_hp += 10
		hp = mini(max_hp, hp + 45)
	check_evolutions()


func apply_relic(relic_id: String) -> void:
	if not relics.has(relic_id):
		relics.append(relic_id)


func apply_cursed_deal(cursed_id: String) -> void:
	if cursed_deals.has(cursed_id):
		return
	cursed_deals.append(cursed_id)
	if cursed_id == "glass_fang":
		max_hp = maxi(35, roundi(float(max_hp) * 0.70))
		hp = mini(hp, max_hp)
	elif cursed_id == "titan_shell":
		max_hp += 70
		hp = mini(max_hp, hp + 70)
	elif cursed_id == "volatile_core":
		max_hp = maxi(35, max_hp - 18)
		hp = mini(hp, max_hp)


func check_evolutions() -> Array[String]:
	var newly_evolved: Array[String] = []
	for rig in weapons:
		if rig.evolved or rig.tier < 4:
			continue
		var def: Dictionary = GameData.WEAPONS[rig.weapon_id]
		var syn_up: String = str(def.get("synergy_upgrade", ""))
		var evo_id: String = str(def.get("evolution_id", ""))
		if syn_up != "" and evo_id != "" and get_upgrade_stacks(syn_up) >= 1:
			rig.evolve_to(evo_id)
			newly_evolved.append(evo_id)
			weapon_evolved.emit(evo_id, rig)
	return newly_evolved


func get_serialized_weapons() -> Array:
	var out: Array = []
	for rig in weapons:
		out.append({"uid": rig.uid, "weapon_id": rig.weapon_id, "tier": rig.tier, "evolved": rig.evolved, "evolution_id": rig.evolution_id})
	return out


func update_weapon_slots(dt: float, snap: bool = false) -> void:
	var count: int = weapons.size()
	if count == 0:
		return
	var rx: float = GameConfig.WEAPON_RING_RADIUS_X
	var ry: float = GameConfig.WEAPON_RING_RADIUS_Y
	for i in range(count):
		var angle: float = 0.0
		if count == 1:
			angle = 0.0
		elif count == 2:
			angle = 0.0 if i == 0 else PI
		elif count == 3:
			var a3: Array[float] = [-PI * 0.16, PI + PI * 0.16, PI * 0.5]
			angle = a3[i]
		else:
			var base: float = -PI * 0.25 if count == 4 else (-PI / 6.0 if count == 6 else -PI * 0.5)
			angle = base + (float(i) * TAU) / float(count)

		var rig: WeaponRig = weapons[i]
		rig.slot_angle = angle
		var target_slot: Vector2 = global_position + Vector2(cos(angle) * rx, sin(angle) * ry)
		rig.update_orbit_spring(dt, target_slot, snap)


func try_dash(move_input: Vector2) -> bool:
	if downed or is_dashing or dash_cooldown_timer > 0.0:
		return false
	var dir: Vector2 = move_input.normalized() if move_input.length_squared() > 0.01 else Vector2(cos(facing_angle), sin(facing_angle))
	is_dashing = true
	dash_timer = GameConfig.PLAYER_DASH_DURATION
	dash_cooldown_timer = get_dash_cooldown_duration()
	dash_dir = dir
	facing_angle = dir.angle()
	if absf(dir.x) > 0.1:
		facing_sign = 1.0 if dir.x >= 0.0 else -1.0
	invuln_timer = maxf(invuln_timer, GameConfig.PLAYER_DASH_IFRAMES)
	if perfect_dodge_cooldown <= 0.0:
		perfect_dodge_window = GameConfig.PLAYER_DASH_DURATION + 0.05
	else:
		perfect_dodge_window = 0.0
	dash_trail_timer = 0.0
	trigger_squash(Vector2(1.28, 0.76), 0.18)
	dash_started.emit(self, dir)
	return true


func step_actor(dt: float, move_input: Vector2) -> void:
	_anim_time += dt
	if invuln_timer > 0.0:
		invuln_timer = maxf(0.0, invuln_timer - dt)
	if hit_flash_timer > 0.0:
		hit_flash_timer = maxf(0.0, hit_flash_timer - dt)
	if dash_cooldown_timer > 0.0:
		dash_cooldown_timer = maxf(0.0, dash_cooldown_timer - dt)
	if stealth_timer > 0.0:
		stealth_timer = maxf(0.0, stealth_timer - dt)
	if shield_timer > 0.0:
		shield_timer = maxf(0.0, shield_timer - dt)
		if shield_timer <= 0.0:
			shield_hits = 0
	if clone_timer > 0.0:
		clone_timer = maxf(0.0, clone_timer - dt)
	if bomb_fx_timer > 0.0:
		bomb_fx_timer = maxf(0.0, bomb_fx_timer - dt)
	if perfect_dodge_window > 0.0:
		perfect_dodge_window = maxf(0.0, perfect_dodge_window - dt)
	if perfect_dodge_cooldown > 0.0:
		perfect_dodge_cooldown = maxf(0.0, perfect_dodge_cooldown - dt)
	if fury_buff_timer > 0.0:
		fury_buff_timer = maxf(0.0, fury_buff_timer - dt)
	if combo_decay_timer > 0.0:
		combo_decay_timer = maxf(0.0, combo_decay_timer - dt)
		if combo_decay_timer <= 0.0:
			perfect_dodge_combo = 0

	if downed:
		velocity *= exp(-12.0 * dt)
		stride_amount *= exp(-10.0 * dt)
		_move_tilt = lerpf(_move_tilt, 0.0, 1.0 - exp(-10.0 * dt))
		is_moving = false
		update_weapon_slots(dt, false)
		_update_visual_nodes()
		queue_redraw()
		return

	if is_dashing:
		dash_timer -= dt
		velocity = dash_dir * GameConfig.PLAYER_DASH_SPEED
		if dash_timer <= 0.0:
			is_dashing = false
			velocity *= 0.45
	else:
		var spd: float = get_move_speed()
		var target_vel: Vector2 = move_input.limit_length(1.0) * spd
		var has_in: bool = move_input.length_squared() > 0.001
		var rate: float = GameConfig.PLAYER_ACCEL if has_in else GameConfig.PLAYER_FRICTION
		velocity = velocity.lerp(target_vel, 1.0 - exp(-rate * dt))
		if has_in:
			facing_angle = lerp_angle(facing_angle, move_input.angle(), 1.0 - exp(-16.0 * dt))
			if absf(move_input.x) > 0.08:
				facing_sign = 1.0 if move_input.x >= 0.0 else -1.0

	# Real Godot CharacterBody2D physics slide against cave walls & polygonal rocks!
	move_and_slide()
	global_position = Vector2(
		clampf(global_position.x, GameConfig.ARENA_LEFT + radius, GameConfig.ARENA_RIGHT - radius),
		clampf(global_position.y, GameConfig.ARENA_TOP + radius, GameConfig.ARENA_BOTTOM - radius)
	)

	var speed_mag: float = velocity.length()
	var target_stride: float = 0.35 if is_dashing else clampf(speed_mag / maxf(1.0, get_move_speed()), 0.0, 1.0)
	stride_amount = lerpf(stride_amount, target_stride, 1.0 - exp(-14.0 * dt))
	is_moving = speed_mag > 22.0

	var desired_tilt: float = clampf(velocity.x / maxf(1.0, get_move_speed()), -1.0, 1.0) * 0.11
	_move_tilt = lerpf(_move_tilt, desired_tilt, 1.0 - exp(-12.0 * dt))

	# Fortress Stance charge while standing still
	if has_relic("fortress") and speed_mag < 24.0 and not is_dashing:
		still_timer = minf(0.8, still_timer + dt)
		fortress_ratio = clampf(still_timer / 0.8, 0.0, 1.0)
	else:
		still_timer = maxf(0.0, still_timer - dt * 2.5)
		fortress_ratio = clampf(still_timer / 0.8, 0.0, 1.0)

	if is_moving and not is_dashing:
		walk_phase += (speed_mag / 20.0) * dt * PI * 0.72
		var cur_step: int = int(floorf(walk_phase / PI))
		if cur_step != _prev_step_index:
			_prev_step_index = cur_step
			if _squash_tween == null or not _squash_tween.is_running():
				trigger_squash(Vector2(1.07, 0.94), 0.13)
		_step_dust_timer -= dt
		if _step_dust_timer <= 0.0:
			_step_dust_timer = 0.17
			step_dust_requested.emit(global_position + Vector2(0.0, 18.0), velocity.normalized())
	else:
		_step_dust_timer = minf(_step_dust_timer, 0.06)

	update_weapon_slots(dt, false)
	_update_visual_nodes()
	queue_redraw()


func _update_visual_nodes() -> void:
	if _body_pivot == null:
		return
	var walk_sin: float = sin(walk_phase)
	var hop_y: float = 7.0 if downed else -absf(walk_sin) * 4.4 * stride_amount
	var tilt: float = -0.35 * facing_sign if downed else (_move_tilt + walk_sin * 0.095 * stride_amount)
	var breath: float = sin(_anim_time * 3.4) * 0.028
	var sx: float = (1.0 + breath - stride_amount * 0.025) * _squash_scale.x
	var sy: float = (1.0 - breath + absf(walk_sin) * 0.055 * stride_amount) * _squash_scale.y

	_body_pivot.position = Vector2(0.0, hop_y)
	_body_pivot.rotation = tilt
	_body_pivot.scale = Vector2(sx * facing_sign, sy)

	if _hero_shader_mat != null:
		var flash_ratio: float = clampf(hit_flash_timer / maxf(0.001, GameConfig.HIT_FLASH_DURATION), 0.0, 1.0)
		_hero_shader_mat.set_shader_parameter("flash_amount", flash_ratio)
		_hero_shader_mat.set_shader_parameter("mix_amount", 0.48)

	var target_alpha: float = 0.36 if is_stealthed() else (0.76 if is_clone else 1.0)
	modulate.a = target_alpha


func _draw() -> void:
	var flash_mix: float = 0.48 * clampf(hit_flash_timer / maxf(0.001, GameConfig.HIT_FLASH_DURATION), 0.0, 1.0)
	var is_guest: bool = (not is_clone) and (variant == "guest")
	var walk_sin: float = sin(walk_phase)
	var walk_cos: float = cos(walk_phase)
	# Always preserve thick black cartoon outlines even during hit flash!
	var stroke_col: Color = Color("#0b3838") if is_clone else GameConfig.COL_OUTLINE

	# 1. Co-op Ground Ring / Fortress Stance Ring / Ground Contact Shadow
	if is_guest or NetworkManager.is_coop_active():
		var ring_col: Color = GameConfig.COL_P2_RING if is_guest else GameConfig.COL_P1_RING
		draw_arc(Vector2(0.0, 18.0), 27.0, 0.0, TAU, 32, Color(ring_col.r, ring_col.g, ring_col.b, 0.72), 3.6, true)

	if has_relic("fortress") and fortress_ratio > 0.05:
		var f_r: float = 33.0 + fortress_ratio * 8.0
		draw_arc(Vector2(0.0, 12.0), f_r, 0.0, TAU, 8, Color(0.55, 0.85, 1.0, 0.48 * fortress_ratio), 4.0, true)

	# Ground drop shadow
	_draw_ellipse(Vector2(0.0, 22.0), 20.5, 6.4, Color(0.043, 0.039, 0.047, 0.44), Color.TRANSPARENT, 0.0)

	# 2. Articulated Stubby Cartoon Legs & Rounded Feet with Thick Black Outlines (All Heroes + Battle Clones!)
	var base_leg: Color = (
		Color("#74e8dc") if is_clone else (
			Color("#6e656c") if hero_id == "armored" else (
				Color("#534375") if hero_id == "swift" else GameConfig.COL_SHROOM_STALK_SHADE
			)
		)
	)
	var base_foot: Color = (
		Color("#4ad4c8") if is_clone else (
			Color("#4c454c") if hero_id == "armored" else (
				Color("#3b2d59") if hero_id == "swift" else GameConfig.COL_SHROOM_FOOT
			)
		)
	)
	var leg_near: Color = base_leg.lerp(Color.WHITE, flash_mix)
	var leg_far: Color = base_leg.darkened(0.16).lerp(Color.WHITE, flash_mix)
	var foot_near: Color = base_foot.lerp(Color.WHITE, flash_mix)
	var foot_far: Color = base_foot.darkened(0.16).lerp(Color.WHITE, flash_mix)

	var hop_y: float = 7.0 if downed else -absf(walk_sin) * 4.4 * stride_amount
	var stride_x: float = 7.2 * stride_amount if is_moving else 0.0
	var lift_h: float = 5.4 * stride_amount if is_moving else 0.0

	var l_hip: Vector2 = Vector2(-7.5 * facing_sign, 10.5 + hop_y * 0.45)
	var r_hip: Vector2 = Vector2(7.5 * facing_sign, 10.5 + hop_y * 0.45)
	var l_foot: Vector2 = Vector2(-8.2 * facing_sign + walk_sin * stride_x, 20.5 - maxf(0.0, walk_cos) * lift_h)
	var r_foot: Vector2 = Vector2(8.2 * facing_sign - walk_sin * stride_x, 20.5 - maxf(0.0, -walk_cos) * lift_h)
	if downed:
		l_foot = Vector2(-11.0 * facing_sign, 20.0)
		r_foot = Vector2(11.0 * facing_sign, 20.0)

	# Draw back-swing leg first for clean depth layering
	if walk_cos >= 0.0:
		_draw_stubby_leg(r_hip, r_foot, leg_far, foot_far, stroke_col)
		_draw_stubby_leg(l_hip, l_foot, leg_near, foot_near, stroke_col)
	else:
		_draw_stubby_leg(l_hip, l_foot, leg_far, foot_far, stroke_col)
		_draw_stubby_leg(r_hip, r_foot, leg_near, foot_near, stroke_col)

	# 3. Classic Grumpy Cave Shroom drawn smoothly (Armored & Swift use their PNG sprites in _hero_sprite!)
	if hero_id == "classic":
		var tilt: float = -0.35 * facing_sign if downed else (_move_tilt + walk_sin * 0.095 * stride_amount)
		var breath: float = sin(_anim_time * 3.4) * 0.028
		var sx: float = (1.0 + breath - stride_amount * 0.025) * _squash_scale.x * facing_sign
		var sy: float = (1.0 - breath + absf(walk_sin) * 0.055 * stride_amount) * _squash_scale.y

		draw_set_transform(Vector2(0.0, hop_y), tilt, Vector2(sx, sy))
		_draw_classic_shroom_body(flash_mix, is_guest, stroke_col)
		draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	elif is_guest:
		# Player 2 bright amber scarf badge for Armored/Swift sprite heroes in Co-op!
		var flutter: float = sin(_anim_time * 13.0 + walk_phase) * 3.0
		var tail: PackedVector2Array = PackedVector2Array([
			Vector2(-12.0 * facing_sign, -2.0),
			Vector2(-26.0 * facing_sign, 1.0 + flutter),
			Vector2(-22.0 * facing_sign, 7.0 + flutter),
			Vector2(-11.0 * facing_sign, 4.0),
		])
		draw_colored_polygon(tail, GameConfig.COL_P2_BANDANA.lerp(Color.WHITE, flash_mix))
		var ctail: PackedVector2Array = tail.duplicate()
		ctail.append(tail[0])
		draw_polyline(ctail, GameConfig.COL_OUTLINE, 2.8, true)

	# 4. Protective Shield Bubble Overlay
	if has_shield():
		var pulse: float = 0.88 + 0.12 * sin(_anim_time * 8.0)
		draw_circle(Vector2(0.0, -4.0), 36.0 * pulse, Color(0.30, 0.77, 1.0, 0.15))
		draw_arc(Vector2(0.0, -4.0), 36.0 * pulse, 0.0, TAU, 32, GameConfig.COL_OUTLINE, 5.2, true)
		draw_arc(Vector2(0.0, -4.0), 36.0 * pulse, 0.0, TAU, 32, GameConfig.COL_SHIELD_BLUE, 2.8, true)

	# 5. Co-op Downed Revive Circle
	if downed:
		draw_arc(Vector2.ZERO, GameConfig.COOP_REVIVE_RADIUS, 0.0, TAU, 36, Color(0.95, 0.81, 0.49, 0.42), 4.0, true)
		if revive_progress > 0.01:
			draw_arc(Vector2.ZERO, GameConfig.COOP_REVIVE_RADIUS, -PI * 0.5, -PI * 0.5 + TAU * revive_progress, 36, GameConfig.COL_STAT_POS, 6.0, true)


func _draw_stubby_leg(hip: Vector2, foot: Vector2, leg_col: Color, foot_col: Color, stroke_col: Color) -> void:
	# Short thick cartoon leg connecting hip into rounded stubby cartoon boot/foot
	var ankle: Vector2 = foot + Vector2(0.0, -2.5)
	draw_line(hip, ankle, stroke_col, 11.4, true)
	draw_line(hip, ankle, leg_col, 5.4, true)
	draw_circle(hip, 4.0, stroke_col)
	draw_circle(hip, 2.4, leg_col)
	# Rounded stubby cartoon foot oriented slightly forward
	var toe_center: Vector2 = foot + Vector2(1.8 * facing_sign, 0.0)
	_draw_ellipse(toe_center, 7.2, 4.5, foot_col, stroke_col, 3.2)


func _draw_classic_shroom_body(flash_mix: float, is_guest: bool, stroke_col: Color) -> void:
	var stalk_col: Color = (Color("#c8fff7") if is_clone else (Color("#e2d4f5") if is_stealthed() else GameConfig.COL_SHROOM_STALK)).lerp(Color.WHITE, flash_mix)
	var stalk_shade: Color = (Color("#8ee8dc") if is_clone else GameConfig.COL_SHROOM_STALK_SHADE).lerp(Color.WHITE, flash_mix)
	var cap_col: Color = (GameConfig.COL_CLONE_CYAN if is_clone else (GameConfig.COL_P2_CAP if is_guest else GameConfig.COL_SHROOM_CAP)).lerp(Color.WHITE, flash_mix)
	var cap_hi: Color = (Color("#b3fff3") if is_clone else (GameConfig.COL_P2_CAP_HI if is_guest else GameConfig.COL_SHROOM_CAP_HI)).lerp(Color.WHITE, flash_mix)
	var cap_shade: Color = (GameConfig.COL_CLONE_DEEP if is_clone else (GameConfig.COL_P2_CAP_SHADE if is_guest else GameConfig.COL_SHROOM_CAP_SHADE)).lerp(Color.WHITE, flash_mix)
	var spot_col: Color = (Color("#e8fffb") if is_clone else (GameConfig.COL_P2_SPOT if is_guest else GameConfig.COL_SHROOM_SPOT)).lerp(Color.WHITE, flash_mix)

	# Player 2 fluttering bandana tails behind stalk
	if is_guest:
		var flutter: float = sin(_anim_time * 13.0 + walk_phase) * 3.2
		var b_poly: PackedVector2Array = PackedVector2Array([
			Vector2(-12.0, -1.5), Vector2(-28.0, 1.5 + flutter), Vector2(-24.0, 6.5 + flutter), Vector2(-12.0, 3.5)
		])
		draw_colored_polygon(b_poly, GameConfig.COL_P2_BANDANA.lerp(Color.WHITE, flash_mix))
		var cb: PackedVector2Array = b_poly.duplicate()
		cb.append(b_poly[0])
		draw_polyline(cb, stroke_col, 3.0, true)

	# Smooth chubby pale stalk body
	var stalk: PackedVector2Array = PackedVector2Array([
		Vector2(-14.0, -4.0), Vector2(-15.5, 4.0), Vector2(-14.8, 11.2), Vector2(-11.2, 16.2),
		Vector2(-5.0, 17.2), Vector2(5.0, 17.2), Vector2(11.2, 16.2),
		Vector2(14.8, 11.2), Vector2(15.5, 4.0), Vector2(14.0, -4.0),
	])
	draw_colored_polygon(stalk, stalk_col)
	var s_bot: PackedVector2Array = PackedVector2Array([
		Vector2(-13.8, 11.6), Vector2(-10.8, 15.8), Vector2(10.8, 15.8), Vector2(13.8, 11.6)
	])
	draw_colored_polygon(s_bot, stalk_shade)
	var c_stalk: PackedVector2Array = stalk.duplicate()
	c_stalk.append(stalk[0])
	draw_polyline(c_stalk, stroke_col, 3.6, true)

	# Player 2 scarf collar
	if is_guest:
		draw_rect(Rect2(-14.0, 11.2, 28.0, 5.4), GameConfig.COL_P2_BANDANA.lerp(Color.WHITE, flash_mix), true)
		draw_rect(Rect2(-14.0, 11.2, 28.0, 5.4), stroke_col, false, 2.6)

	# Fierce Grumpy Eyes & V-Eyebrows (ALWAYS crisp & preserved even during hit flash!)
	var local_lx: float = cos(look_angle) * facing_sign
	var local_ly: float = sin(look_angle)
	var ex_s: float = clampf(local_lx * 2.1, -1.6, 2.2)
	var ey_s: float = clampf(local_ly * 1.0, -1.0, 1.2)
	if downed:
		for ex in [-5.2, 6.4]:
			draw_line(Vector2(ex - 3.4, 3.0), Vector2(ex + 3.4, 9.4), stroke_col, 2.8, true)
			draw_line(Vector2(ex + 3.4, 3.0), Vector2(ex - 3.4, 9.4), stroke_col, 2.8, true)
	elif invuln_timer > 0.45 and not is_dashing:
		draw_polyline(PackedVector2Array([Vector2(-8.5, 2.5), Vector2(-4.0, 6.0), Vector2(-8.5, 9.5)]), stroke_col, 3.2, true)
		draw_polyline(PackedVector2Array([Vector2(9.5, 2.5), Vector2(5.0, 6.0), Vector2(9.5, 9.5)]), stroke_col, 3.2, true)
	else:
		var lx: float = -5.0 + ex_s * 0.55
		var rx: float = 6.8 + ex_s * 0.55
		var ey: float = 6.2 + ey_s * 0.5
		_draw_ellipse(Vector2(lx, ey), 4.0, 4.3, Color.WHITE, stroke_col, 2.5)
		_draw_ellipse(Vector2(rx, ey), 4.0, 4.3, Color.WHITE, stroke_col, 2.5)
		draw_circle(Vector2(lx + ex_s * 0.5, ey + ey_s * 0.4), 2.2, stroke_col)
		draw_circle(Vector2(rx + ex_s * 0.5, ey + ey_s * 0.4), 2.2, stroke_col)
		draw_circle(Vector2(lx - 0.8, ey - 1.2), 0.9, Color.WHITE)
		draw_circle(Vector2(rx - 0.8, ey - 1.2), 0.9, Color.WHITE)
		draw_line(Vector2(lx - 5.0, ey - 5.0), Vector2(lx + 3.8, ey - 1.6), stroke_col, 3.8, true)
		draw_line(Vector2(rx + 5.0, ey - 5.0), Vector2(rx - 3.8, ey - 1.6), stroke_col, 3.8, true)
	draw_polyline(PackedVector2Array([Vector2(-2.4 + ex_s * 0.3, 13.0), Vector2(0.9 + ex_s * 0.3, 11.8), Vector2(4.2 + ex_s * 0.3, 13.2)]), stroke_col, 2.6, true)

	# Player 2 headband
	if is_guest:
		draw_rect(Rect2(-14.5, -3.5, 29.0, 5.2), GameConfig.COL_P2_BANDANA.lerp(Color.WHITE, flash_mix), true)
		draw_rect(Rect2(-14.5, -3.5, 29.0, 5.2), stroke_col, false, 2.6)

	# Wide Plump Smooth Mushroom Cap with Bone Spots
	var cap_y: float = -3.5 + (1.0 if downed else sin(walk_phase - 0.7) * 1.1 * stride_amount)
	_draw_ellipse(Vector2(0.0, cap_y - 1.0), 24.8, 6.2, cap_shade, stroke_col, 3.4)

	var cap_poly: PackedVector2Array = PackedVector2Array()
	# Smooth upper dome curve (18 steps)
	for i in range(19):
		var a: float = PI + (float(i) / 18.0) * PI
		var px: float = cos(a) * 26.5
		var py: float = cap_y - 2.0 + sin(a) * 28.5
		cap_poly.append(Vector2(px, py))
	# Smooth lower rim curve
	cap_poly.append(Vector2(21.0, cap_y + 1.8))
	cap_poly.append(Vector2(10.0, cap_y + 2.8))
	cap_poly.append(Vector2(0.0, cap_y + 3.0))
	cap_poly.append(Vector2(-10.0, cap_y + 2.8))
	cap_poly.append(Vector2(-21.0, cap_y + 1.8))

	draw_colored_polygon(cap_poly, cap_col)
	_draw_ellipse(Vector2(-6.5, cap_y - 20.5), 13.8, 7.2, cap_hi, Color.TRANSPARENT, 0.0)
	_draw_ellipse(Vector2(-13.5, cap_y - 11.5), 4.6, 3.5, spot_col, stroke_col, 2.2)
	_draw_ellipse(Vector2(1.5, cap_y - 21.0), 4.9, 3.4, spot_col, stroke_col, 2.2)
	_draw_ellipse(Vector2(14.5, cap_y - 11.0), 4.3, 3.2, spot_col, stroke_col, 2.2)
	_draw_ellipse(Vector2(-2.0, cap_y - 9.0), 3.1, 2.4, spot_col, stroke_col, 2.2)

	var c_cap: PackedVector2Array = cap_poly.duplicate()
	c_cap.append(cap_poly[0])
	draw_polyline(c_cap, stroke_col, 4.0, true)


func _draw_ellipse(center: Vector2, rx: float, ry: float, fill: Color, stroke: Color, width: float) -> void:
	var segs: int = 18
	var pts: PackedVector2Array = PackedVector2Array()
	for i in range(segs):
		var a: float = (float(i) / float(segs)) * TAU
		pts.append(center + Vector2(cos(a) * rx, sin(a) * ry))
	if fill.a > 0.001:
		draw_colored_polygon(pts, fill)
	if width > 0.0 and stroke.a > 0.001:
		var closed: PackedVector2Array = pts.duplicate()
		closed.append(pts[0])
		draw_polyline(closed, stroke, width, true)
