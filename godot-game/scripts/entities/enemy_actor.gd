class_name EnemyActor
extends CharacterBody2D

signal action_emitted(enemy: EnemyActor, event_data: Dictionary)

var enemy_uid: int = 0
var archetype: String = "swarmer"
var elite_kind: String = "" # "", "shielded", "splitter", "sniper"
var is_golden_bug: bool = false
var is_mini_splitter: bool = false
var is_flying: bool = false
var is_interceptor: bool = false
var wave_number: int = 1

var hp: int = 42
var max_hp: int = 42
var base_speed: float = 158.0
var radius: float = 15.0
var contact_damage: int = 12
var alive: bool = true

var facing_angle: float = 0.0
var facing_sign: float = 1.0
var hit_flash_timer: float = 0.0
var anim_phase: float = 0.0
var wing_phase: float = 0.0
var weave_seed: float = 0.0
var move_speed_ratio: float = 0.0
var knockback_vel: Vector2 = Vector2.ZERO
var sep_vel: Vector2 = Vector2.ZERO

var state: String = "chase" # chase, windup, charge, recover, aim, retreat, burrow_dive, burrowed, burrow_warn, prime
var state_timer: float = 0.0
var action_cooldown: float = 0.8

# Sub-state fields
var wander_angle: float = 0.0
var wander_timer: float = 0.0
var telegraph_dir: Vector2 = Vector2.RIGHT
var telegraph_progress: float = 0.0
var spit_charge_ratio: float = 0.0
var ember_charge_ratio: float = 0.0
var sniper_angle: float = 0.0
var sniper_aim_progress: float = 0.0
var burrow_progress: float = 0.0
var burrow_trail_timer: float = 0.0
var burrow_last_pos: Vector2 = Vector2.ZERO
var prime_progress: float = 0.0
var drone_accel: float = 0.85
var _nav_repath_timer: float = 0.0
var _nav_waypoint: Vector2 = Vector2.ZERO
var _anim_time: float = 0.0

# Visuals
var _body_pivot: Node2D
var _sprite: Sprite2D
var _shader_mat: ShaderMaterial
var _squash: Vector2 = Vector2.ONE
var _squash_tween: Tween = null
var _draw_size: float = 52.0

static var _textures: Dictionary = {}
static var _hit_shader: Shader = null
static var _elite_shader: Shader = null

const SWARMER_LEGS: Array[Dictionary] = [
	{"hx": -12.0, "hy": 7.5, "fx": -17.5, "fy": 16.5, "kbx": -2.6, "kl": 2.2, "ph": PI, "sx": 6.8, "ly": 4.8, "far": true},
	{"hx": 5.0, "hy": 7.5, "fx": 10.0, "fy": 16.5, "kbx": 2.4, "kl": 2.2, "ph": 0.0, "sx": 6.8, "ly": 4.8, "far": true},
	{"hx": -6.0, "hy": 8.5, "fx": -10.0, "fy": 18.2, "kbx": -1.8, "kl": 2.4, "ph": 0.0, "sx": 7.4, "ly": 5.4, "far": false},
	{"hx": 10.0, "hy": 8.0, "fx": 15.5, "fy": 18.0, "kbx": 3.0, "kl": 2.4, "ph": PI, "sx": 7.4, "ly": 5.4, "far": false},
]

const CHARGER_LEGS: Array[Dictionary] = [
	{"hx": -20.0, "hy": 12.0, "fx": -26.0, "fy": 25.0, "kbx": -3.2, "kl": 2.8, "ph": PI, "sx": 9.0, "ly": 6.2, "far": true},
	{"hx": 9.0, "hy": 12.0, "fx": 14.5, "fy": 25.0, "kbx": 3.2, "kl": 2.8, "ph": 0.0, "sx": 9.0, "ly": 6.2, "far": true},
	{"hx": -12.0, "hy": 13.5, "fx": -16.5, "fy": 27.2, "kbx": -2.8, "kl": 3.0, "ph": 0.0, "sx": 10.0, "ly": 6.8, "far": false},
	{"hx": 15.0, "hy": 13.0, "fx": 22.5, "fy": 27.2, "kbx": 3.6, "kl": 3.0, "ph": PI, "sx": 10.0, "ly": 6.8, "far": false},
]

const SPITTER_LEGS: Array[Dictionary] = [
	{"hx": -17.0, "hy": 8.5, "fx": -22.5, "fy": 19.0, "kbx": -2.8, "kl": 2.6, "ph": PI, "sx": 6.6, "ly": 4.8, "far": true},
	{"hx": 6.0, "hy": 9.0, "fx": 11.5, "fy": 19.0, "kbx": 2.6, "kl": 2.6, "ph": 0.0, "sx": 6.6, "ly": 4.8, "far": true},
	{"hx": -8.0, "hy": 9.8, "fx": -12.0, "fy": 21.2, "kbx": -2.0, "kl": 2.8, "ph": 0.0, "sx": 7.2, "ly": 5.4, "far": false},
	{"hx": 13.0, "hy": 9.5, "fx": 19.5, "fy": 21.0, "kbx": 3.2, "kl": 2.8, "ph": PI, "sx": 7.2, "ly": 5.4, "far": false},
]

const BURROWER_LEGS: Array[Dictionary] = [
	{"hx": -14.0, "hy": 8.5, "fx": -20.0, "fy": 18.0, "kbx": -3.0, "kl": 2.5, "ph": PI, "sx": 7.0, "ly": 5.0, "far": true},
	{"hx": 6.0, "hy": 8.5, "fx": 11.5, "fy": 18.0, "kbx": 2.8, "kl": 2.5, "ph": 0.0, "sx": 7.0, "ly": 5.0, "far": true},
	{"hx": -6.0, "hy": 9.5, "fx": -10.5, "fy": 20.0, "kbx": -2.2, "kl": 2.8, "ph": 0.0, "sx": 7.6, "ly": 5.6, "far": false},
	{"hx": 12.0, "hy": 9.0, "fx": 18.0, "fy": 20.0, "kbx": 3.4, "kl": 2.8, "ph": PI, "sx": 7.6, "ly": 5.6, "far": false},
]


func configure(p_uid: int, p_archetype: String, start_pos: Vector2, hp_mult: float, speed_mult: float, p_wave: int, p_elite: String = "", p_golden: bool = false) -> void:
	enemy_uid = p_uid
	archetype = p_archetype if GameData.ENEMIES.has(p_archetype) else "swarmer"
	wave_number = p_wave
	is_golden_bug = p_golden
	global_position = start_pos
	z_index = 9

	var def: Dictionary = GameData.ENEMIES[archetype]
	is_flying = bool(def["is_flying"])
	radius = float(def["radius"])
	max_hp = maxi(10, roundi(float(def["max_hp"]) * hp_mult))
	base_speed = float(def["speed"]) * speed_mult
	contact_damage = int(def["contact_damage"])
	_draw_size = float(def["draw_size"])

	# Predictive Flanking AI: 40% of Swarmers & Drones intercept player velocity!
	if (archetype == "swarmer" or archetype == "drone") and not is_golden_bug:
		is_interceptor = randf() < 0.40

	if is_golden_bug:
		max_hp = maxi(28, roundi(float(max_hp) * 1.15))
		base_speed *= 1.38

	hp = max_hp
	anim_phase = randf() * TAU
	wing_phase = randf() * TAU
	weave_seed = randf() * TAU
	wander_angle = randf() * TAU
	action_cooldown = randf_range(0.8, 1.65)
	_nav_waypoint = start_pos

	collision_layer = GameConfig.LAYER_ENEMIES
	collision_mask = 0 if is_flying else GameConfig.LAYER_WALLS
	motion_mode = CharacterBody2D.MOTION_MODE_FLOATING

	var shape_node: CollisionShape2D = CollisionShape2D.new()
	var circle: CircleShape2D = CircleShape2D.new()
	circle.radius = radius
	shape_node.shape = circle
	add_child(shape_node)

	_body_pivot = Node2D.new()
	add_child(_body_pivot)

	_sprite = Sprite2D.new()
	_body_pivot.add_child(_sprite)

	if p_elite != "":
		promote_to_elite(p_elite)
	_setup_visuals()

	# Pop-in cartoon squash & stretch via Tween
	_squash = Vector2(0.45, 0.45)
	trigger_squash(Vector2(1.18, 0.86), 0.18)


func promote_to_elite(kind: String) -> void:
	elite_kind = kind
	if kind == "shielded":
		radius = roundf(radius * 1.25)
		max_hp = roundi(float(max_hp) * 2.10)
	elif kind == "splitter":
		radius = roundf(radius * 1.15)
		max_hp = roundi(float(max_hp) * 1.75)
	elif kind == "sniper":
		radius = roundf(radius * 1.12)
		max_hp = roundi(float(max_hp) * 1.55)
		action_cooldown = 1.6
	hp = max_hp


func _setup_visuals() -> void:
	if _hit_shader == null:
		_hit_shader = load("res://shaders/hit_flash.gdshader") as Shader
	if _elite_shader == null:
		_elite_shader = load("res://shaders/elite_outline.gdshader") as Shader

	var def: Dictionary = GameData.ENEMIES[archetype]
	var tex_path: String = str(def["sprite"])
	if not _textures.has(tex_path):
		_textures[tex_path] = load(tex_path)
	var tex: Texture2D = _textures[tex_path] as Texture2D
	_sprite.texture = tex

	var elite_sc: float = 1.24 if elite_kind == "shielded" else (1.14 if elite_kind != "" else (0.76 if is_mini_splitter else 1.0))
	var final_size: float = _draw_size * elite_sc
	if tex != null:
		var sz: Vector2 = tex.get_size()
		var sc: float = final_size / maxf(1.0, maxf(sz.x, sz.y))
		_sprite.scale = Vector2(sc, sc)

	_shader_mat = ShaderMaterial.new()
	if elite_kind != "" or is_golden_bug:
		_shader_mat.shader = _elite_shader
		var outline_col: Color = Color("#ffe066") if is_golden_bug else (
			Color("#f0e6d2") if elite_kind == "shielded" else (
				Color("#b66bff") if elite_kind == "splitter" else Color("#ff4c4c")
			)
		)
		_shader_mat.set_shader_parameter("outline_color", outline_col)
		_shader_mat.set_shader_parameter("outline_width", 4.0)
	else:
		_shader_mat.shader = _hit_shader
		if archetype == "drone":
			_shader_mat.set_shader_parameter("tint_color", Color("#d91e36"))
			_shader_mat.set_shader_parameter("tint_strength", 0.65)
	_sprite.material = _shader_mat


func get_sprite_texture() -> Texture2D:
	return _sprite.texture if _sprite != null else null


func get_effective_draw_size() -> float:
	var elite_sc: float = 1.24 if elite_kind == "shielded" else (1.14 if elite_kind != "" else (0.76 if is_mini_splitter else 1.0))
	return _draw_size * elite_sc


func trigger_squash(target: Vector2, duration: float = 0.14) -> void:
	if _squash_tween != null and _squash_tween.is_valid():
		_squash_tween.kill()
	_squash = target
	_squash_tween = create_tween()
	_squash_tween.tween_property(self, "_squash", Vector2.ONE, duration).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func is_targetable() -> bool:
	if not alive:
		return false
	if state == "burrowed" or state == "burrow_warn" or state == "prime":
		return false
	return true


func can_deal_contact_damage() -> bool:
	if not alive:
		return false
	if state == "burrowed" or state == "burrow_warn" or state == "burrow_dive" or state == "prime":
		return false
	return true


func take_damage(amount: int, knock_dir: Vector2, knock_force: float) -> Dictionary:
	if not alive or not is_targetable():
		return {"applied": 0, "killed": false, "blocked_frontal": false}

	var final_dmg: int = amount
	var blocked_front: bool = false
	# Shielded Elite blocks 80% of incoming damage from the front!
	if elite_kind == "shielded" and knock_dir.length_squared() > 0.01:
		var facing_vec: Vector2 = Vector2(cos(facing_angle), sin(facing_angle))
		if knock_dir.normalized().dot(facing_vec) < -0.25:
			final_dmg = maxi(1, roundi(float(final_dmg) * 0.20))
			blocked_front = true

	hp -= final_dmg
	hit_flash_timer = GameConfig.HIT_FLASH_DURATION
	trigger_squash(Vector2(1.22, 0.80), 0.11)

	var def: Dictionary = GameData.ENEMIES[archetype]
	var resist: float = 0.88 if state == "charge" else float(def["kb_resist"])
	knockback_vel += knock_dir.normalized() * (knock_force * (1.0 - resist))

	if hp <= 0:
		if archetype == "drone":
			hp = 1
			_start_drone_prime()
			return {"applied": final_dmg, "killed": false, "blocked_frontal": blocked_front}
		hp = 0
		alive = false
		return {"applied": final_dmg, "killed": true, "blocked_frontal": blocked_front}
	return {"applied": final_dmg, "killed": false, "blocked_frontal": blocked_front}


func _start_drone_prime() -> void:
	if state == "prime":
		return
	var def: Dictionary = GameData.ENEMIES["drone"]
	state = "prime"
	state_timer = float(def["prime_duration"])
	prime_progress = 0.0
	velocity *= 0.2
	action_emitted.emit(self, {"type": "drone_prime", "pos": global_position})


func step_enemy(dt: float, target_pos: Vector2, target_vel: Vector2, target_visible: bool, arena: ArenaManager) -> void:
	if not alive:
		return
	_anim_time += dt
	if hit_flash_timer > 0.0:
		hit_flash_timer = maxf(0.0, hit_flash_timer - dt)
	if action_cooldown > 0.0:
		action_cooldown = maxf(0.0, action_cooldown - dt)
	if is_flying:
		wing_phase += dt * (62.0 if state == "prime" else (50.0 if archetype == "drone" else 38.0))

	# Smart navigation pathing for ground bugs (routed around static rocks & lava/venom pools!)
	var nav_goal: Vector2 = target_pos
	if is_interceptor and target_visible:
		nav_goal = arena.clamp_to_arena(target_pos + target_vel * 0.55, radius + 10.0) if arena != null else (target_pos + target_vel * 0.55)

	if not is_flying and state == "chase" and target_visible and arena != null:
		_nav_repath_timer -= dt
		if _nav_repath_timer <= 0.0:
			_nav_repath_timer = 0.28
			_nav_waypoint = arena.get_navigation_next_point(global_position, nav_goal)
		if _nav_waypoint.distance_squared_to(global_position) > 36.0:
			nav_goal = _nav_waypoint

	# State machine per archetype / elite
	if not target_visible and state != "prime" and state != "burrow_warn":
		_update_stealth_wander(dt)
	elif is_golden_bug:
		_update_golden_bug(dt, target_pos)
	elif elite_kind == "sniper":
		_update_sniper_elite(dt, target_pos)
	elif archetype == "swarmer":
		_update_swarmer(dt, nav_goal)
	elif archetype == "charger":
		_update_charger(dt, target_pos, nav_goal)
	elif archetype == "spitter":
		_update_spitter(dt, target_pos, target_vel, nav_goal)
	elif archetype == "burrower":
		_update_burrower(dt, target_pos)
	elif archetype == "flyer":
		_update_flyer(dt, target_pos, target_vel)
	elif archetype == "drone":
		_update_drone(dt, nav_goal)

	if not alive:
		return

	# Secondary smooth hazard & rock steering avoidance so ground enemies never walk into lava/venom pools!
	if arena != null and not is_flying and state != "charge" and state != "burrowed" and state != "burrow_warn" and state != "burrow_dive":
		var avoid: Vector2 = arena.compute_hazard_avoidance(global_position, radius, target_pos)
		if avoid.length_squared() > 0.001:
			velocity = velocity.lerp(avoid.normalized() * base_speed * 1.15, 1.0 - exp(-10.0 * dt))

	var sep_w: float = 0.04 if (state == "windup" or state == "charge" or state == "burrowed" or state == "burrow_warn" or state == "prime") else 1.0
	var prev_pos: Vector2 = global_position
	var desired_v: Vector2 = velocity
	velocity = desired_v + sep_vel * sep_w + knockback_vel

	if is_flying or state == "burrowed":
		global_position += velocity * dt
		global_position = arena.clamp_to_arena(global_position, radius) if arena != null else global_position
	else:
		move_and_slide()
		if get_slide_collision_count() > 0 and archetype == "charger" and state == "charge":
			state = "recover"
			state_timer = 0.72
			desired_v = Vector2.ZERO
		global_position = arena.clamp_to_arena(global_position, radius) if arena != null else global_position

	velocity = desired_v
	sep_vel *= exp(-9.5 * dt)
	knockback_vel *= exp(-10.5 * dt)
	if knockback_vel.length_squared() < 4.0:
		knockback_vel = Vector2.ZERO

	# Update facing & animated gait
	var dx_to_p: float = target_pos.x - global_position.x
	if archetype == "charger" and (state == "windup" or state == "charge"):
		if absf(telegraph_dir.x) > 0.05:
			facing_sign = 1.0 if telegraph_dir.x >= 0.0 else -1.0
	elif absf(dx_to_p) > 4.0 and target_visible:
		facing_sign = 1.0 if dx_to_p >= 0.0 else -1.0
	elif absf(velocity.x) > 10.0:
		facing_sign = 1.0 if velocity.x >= 0.0 else -1.0

	var stepped: float = global_position.distance_to(prev_pos)
	var walk_spd: float = stepped / maxf(0.001, dt)
	move_speed_ratio = lerpf(move_speed_ratio, clampf(walk_spd / maxf(1.0, base_speed), 0.0, 1.5), 1.0 - exp(-14.0 * dt))
	anim_phase += stepped * (0.14 if archetype == "charger" else 0.22)

	_update_visual_nodes()
	queue_redraw()


func _update_stealth_wander(dt: float) -> void:
	if state == "windup" or state == "aim":
		state = "chase"
		telegraph_progress = 0.0
		spit_charge_ratio = 0.0
		ember_charge_ratio = 0.0
		sniper_aim_progress = 0.0
	wander_timer -= dt
	if wander_timer <= 0.0:
		wander_timer = randf_range(0.75, 1.55)
		wander_angle += randf_range(-1.4, 1.4)
	if global_position.x < GameConfig.ARENA_LEFT + 70.0 or global_position.x > GameConfig.ARENA_RIGHT - 70.0 or global_position.y < GameConfig.ARENA_TOP + 70.0 or global_position.y > GameConfig.ARENA_BOTTOM - 70.0:
		wander_angle = (GameConfig.ARENA_CENTER - global_position).angle() + randf_range(-0.5, 0.5)
	velocity = velocity.lerp(Vector2(cos(wander_angle), sin(wander_angle)) * (base_speed * 0.62), 1.0 - exp(-5.5 * dt))
	facing_angle = wander_angle


func _update_golden_bug(dt: float, player_pos: Vector2) -> void:
	# Golden Swarm loot bugs dart evasively around the arena!
	wander_timer -= dt
	if wander_timer <= 0.0:
		wander_timer = randf_range(0.65, 1.35)
		var away: Vector2 = (global_position - player_pos).normalized()
		var tang: Vector2 = Vector2(-away.y, away.x) * (1.0 if sin(weave_seed) >= 0.0 else -1.0)
		wander_angle = (away * 0.55 + tang * 0.85).angle() + randf_range(-0.4, 0.4)
	if global_position.x < GameConfig.ARENA_LEFT + 90.0 or global_position.x > GameConfig.ARENA_RIGHT - 90.0 or global_position.y < GameConfig.ARENA_TOP + 90.0 or global_position.y > GameConfig.ARENA_BOTTOM - 90.0:
		wander_angle = (GameConfig.ARENA_CENTER - global_position).angle()
	velocity = velocity.lerp(Vector2(cos(wander_angle), sin(wander_angle)) * base_speed, 1.0 - exp(-8.0 * dt))
	facing_angle = wander_angle


func _update_swarmer(dt: float, goal: Vector2) -> void:
	var to_g: Vector2 = goal - global_position
	var base_a: float = to_g.angle()
	var flank_str: float = clampf((to_g.length() - 65.0) / 180.0, 0.0, 1.0)
	var flank_off: float = sin(weave_seed * 2.3) * 0.42 * flank_str
	var weave: float = sin(anim_phase * 0.55 + weave_seed) * 0.24
	var move_a: float = base_a + flank_off + weave
	velocity = velocity.lerp(Vector2(cos(move_a), sin(move_a)) * base_speed, 1.0 - exp(-9.5 * dt))
	facing_angle = base_a


func _update_sniper_elite(dt: float, player_pos: Vector2) -> void:
	var to_p: Vector2 = player_pos - global_position
	var dist: float = maxf(1.0, to_p.length())
	var dir: Vector2 = to_p / dist
	facing_angle = dir.angle()

	if state == "aim":
		state_timer -= dt
		velocity *= exp(-12.0 * dt)
		sniper_aim_progress = clampf(1.0 - state_timer / 0.9, 0.0, 1.0)
		if sniper_aim_progress < 0.72:
			sniper_angle = facing_angle
		if state_timer <= 0.0:
			state = "chase"
			sniper_aim_progress = 0.0
			action_cooldown = 2.6
			action_emitted.emit(self, {
				"type": "sniper_fire",
				"pos": global_position + Vector2(cos(sniper_angle), sin(sniper_angle)) * (radius + 10.0),
				"dir": Vector2(cos(sniper_angle), sin(sniper_angle)),
				"speed": 790.0,
				"damage": 26,
			})
		return

	sniper_aim_progress = 0.0
	var desired_v: Vector2
	if dist < 300.0:
		desired_v = -dir * base_speed * 0.95
	elif dist > 460.0:
		desired_v = dir * base_speed * 0.85
	else:
		var sign_s: float = 1.0 if weave_seed > PI else -1.0
		desired_v = Vector2(-dir.y, dir.x) * sign_s * base_speed * 0.55
	velocity = velocity.lerp(desired_v, 1.0 - exp(-6.5 * dt))

	if action_cooldown <= 0.0 and dist < 620.0:
		state = "aim"
		state_timer = 0.9
		sniper_angle = facing_angle


func _update_charger(dt: float, player_pos: Vector2, nav_goal: Vector2) -> void:
	var def: Dictionary = GameData.ENEMIES["charger"]
	var to_p: Vector2 = player_pos - global_position
	var dist: float = to_p.length()

	if state == "chase":
		telegraph_progress = 0.0
		var dir: Vector2 = (nav_goal - global_position).normalized()
		velocity = velocity.lerp(dir * base_speed, 1.0 - exp(-5.5 * dt))
		facing_angle = to_p.angle()
		if dist <= float(def["charge_range"]) and dist > 62.0 and action_cooldown <= 0.0:
			state = "windup"
			state_timer = float(def["charge_windup"])
			telegraph_dir = to_p.normalized()
			facing_angle = telegraph_dir.angle()
			velocity *= 0.15
	elif state == "windup":
		state_timer -= dt
		telegraph_progress = clampf(1.0 - state_timer / float(def["charge_windup"]), 0.0, 1.0)
		if telegraph_progress < 0.35 and dist > 10.0:
			telegraph_dir = to_p.normalized()
			facing_angle = telegraph_dir.angle()
		velocity = -telegraph_dir * 38.0 if telegraph_progress < 0.5 else velocity * exp(-14.0 * dt)
		if state_timer <= 0.0:
			state = "charge"
			state_timer = float(def["charge_duration"])
			telegraph_progress = 0.0
			velocity = telegraph_dir * float(def["charge_speed"])
	elif state == "charge":
		state_timer -= dt
		velocity = telegraph_dir * float(def["charge_speed"])
		if state_timer <= 0.0:
			state = "recover"
			state_timer = float(def["charge_recover"])
			action_cooldown = float(def["charge_cooldown"])
	else:
		state_timer -= dt
		velocity *= exp(-8.5 * dt)
		if state_timer <= 0.0:
			state = "chase"


func _update_spitter(dt: float, player_pos: Vector2, player_vel: Vector2, nav_goal: Vector2) -> void:
	var def: Dictionary = GameData.ENEMIES["spitter"]
	var to_p: Vector2 = player_pos - global_position
	var dist: float = maxf(1.0, to_p.length())
	var dir_p: Vector2 = to_p / dist
	facing_angle = dir_p.angle()

	if state == "aim":
		state_timer -= dt
		velocity *= exp(-10.0 * dt)
		spit_charge_ratio = clampf(1.0 - state_timer / float(def["spit_windup"]), 0.0, 1.0)
		if state_timer <= 0.0:
			state = "chase"
			spit_charge_ratio = 0.0
			action_cooldown = float(def["spit_cooldown"])
			var spd: float = float(def["spit_speed"])
			var lead_t: float = clampf(dist / spd, 0.0, 0.45) * 0.45
			var aim_dir: Vector2 = ((player_pos + player_vel * lead_t) - global_position).normalized()
			action_emitted.emit(self, {
				"type": "spit_fire",
				"pos": global_position + aim_dir * (radius + 6.0),
				"dir": aim_dir,
				"speed": spd,
				"damage": int(def["spit_damage"]),
			})
		return

	spit_charge_ratio = 0.0
	var pref: float = float(def["preferred_range"])
	var ret: float = float(def["retreat_range"])
	var desired_v: Vector2
	if dist < ret:
		desired_v = -dir_p * base_speed * 0.95
	elif dist > pref:
		desired_v = (nav_goal - global_position).normalized() * base_speed
	else:
		var sign_s: float = 1.0 if sin(weave_seed) >= 0.0 else -1.0
		desired_v = Vector2(-dir_p.y, dir_p.x) * sign_s * base_speed * 0.58
	velocity = velocity.lerp(desired_v, 1.0 - exp(-7.0 * dt))

	if action_cooldown <= 0.0 and dist < 440.0:
		state = "aim"
		state_timer = float(def["spit_windup"])


func _update_burrower(dt: float, player_pos: Vector2) -> void:
	var def: Dictionary = GameData.ENEMIES["burrower"]
	var to_p: Vector2 = player_pos - global_position
	var dist: float = to_p.length()
	var dir_p: Vector2 = to_p.normalized() if dist > 1.0 else Vector2.RIGHT
	facing_angle = dir_p.angle()

	if state == "chase":
		velocity = velocity.lerp(dir_p * base_speed, 1.0 - exp(-7.5 * dt))
		if action_cooldown <= 0.0 and dist > 95.0 and dist < 480.0:
			state = "burrow_dive"
			state_timer = float(def["dive_duration"])
			burrow_progress = 0.0
	elif state == "burrow_dive":
		state_timer -= dt
		velocity *= exp(-12.0 * dt)
		burrow_progress = clampf(1.0 - state_timer / float(def["dive_duration"]), 0.0, 1.0)
		if state_timer <= 0.0:
			state = "burrowed"
			state_timer = float(def["burrow_max_duration"])
			burrow_last_pos = global_position
			burrow_trail_timer = 0.0
	elif state == "burrowed":
		state_timer -= dt
		var b_spd: float = base_speed * float(def["burrow_speed_mult"])
		velocity = velocity.lerp(dir_p * b_spd, 1.0 - exp(-6.0 * dt))
		burrow_trail_timer -= dt
		if burrow_trail_timer <= 0.0:
			burrow_trail_timer = 0.09
			action_emitted.emit(self, {"type": "burrow_trail", "from": burrow_last_pos, "to": global_position})
			burrow_last_pos = global_position
		if state_timer <= 0.0 or dist <= 76.0:
			state = "burrow_warn"
			state_timer = float(def["warn_duration"])
			burrow_progress = 0.0
			velocity = Vector2.ZERO
	elif state == "burrow_warn":
		state_timer -= dt
		burrow_progress = clampf(1.0 - state_timer / float(def["warn_duration"]), 0.0, 1.0)
		velocity = Vector2.ZERO
		if state_timer <= 0.0:
			state = "chase"
			action_cooldown = float(def["surface_duration"])
			trigger_squash(Vector2(0.75, 1.32), 0.22)
			action_emitted.emit(self, {
				"type": "burrow_emerge",
				"pos": global_position,
				"damage": int(def["emerge_damage"]),
				"pebble_speed": float(def["pebble_speed"]),
				"pebble_damage": int(def["pebble_damage"]),
			})


func _update_flyer(dt: float, player_pos: Vector2, player_vel: Vector2) -> void:
	var def: Dictionary = GameData.ENEMIES["flyer"]
	var to_p: Vector2 = player_pos - global_position
	var dist: float = maxf(1.0, to_p.length())
	var dir_p: Vector2 = to_p / dist
	facing_angle = dir_p.angle()

	if state == "aim":
		state_timer -= dt
		velocity *= exp(-8.0 * dt)
		ember_charge_ratio = clampf(1.0 - state_timer / float(def["ember_windup"]), 0.0, 1.0)
		if state_timer <= 0.0:
			state = "chase"
			ember_charge_ratio = 0.0
			action_cooldown = float(def["ember_cooldown"])
			# Predictive aim lead for Ember Flyer!
			var spd: float = float(def["ember_speed"])
			var lead_t: float = clampf(dist / spd, 0.0, 0.55) * 0.62
			var aim_dir: Vector2 = ((player_pos + player_vel * lead_t) - global_position).normalized()
			action_emitted.emit(self, {
				"type": "ember_fire",
				"pos": global_position + aim_dir * (radius + 6.0),
				"dir": aim_dir,
				"speed": spd,
				"damage": int(def["ember_damage"]),
				"spread": wave_number >= 4,
			})
		return

	ember_charge_ratio = 0.0
	var pref: float = float(def["preferred_range"])
	var ret: float = float(def["retreat_range"])
	var strafe_s: float = 1.0 if sin(weave_seed) >= 0.0 else -1.0
	var desired_v: Vector2
	if dist < ret:
		desired_v = (-dir_p * 0.75 + Vector2(-dir_p.y, dir_p.x) * strafe_s * 0.65).normalized() * base_speed
	elif dist > pref:
		desired_v = (dir_p * 0.8 + Vector2(-dir_p.y, dir_p.x) * strafe_s * 0.45).normalized() * base_speed
	else:
		desired_v = Vector2(-dir_p.y, dir_p.x) * strafe_s * base_speed * 0.82
	velocity = velocity.lerp(desired_v, 1.0 - exp(-7.5 * dt))

	if action_cooldown <= 0.0 and dist < 430.0:
		state = "aim"
		state_timer = float(def["ember_windup"])


func _update_drone(dt: float, goal: Vector2) -> void:
	var def: Dictionary = GameData.ENEMIES["drone"]
	if state == "prime":
		state_timer -= dt
		prime_progress = clampf(1.0 - state_timer / float(def["prime_duration"]), 0.0, 1.0)
		velocity *= exp(-9.0 * dt)
		if state_timer <= 0.0:
			alive = false
			action_emitted.emit(self, {
				"type": "drone_explode",
				"pos": global_position,
				"radius": float(def["blast_radius"]),
				"player_damage": int(def["blast_player_damage"]),
				"enemy_damage": int(def["blast_enemy_damage"]),
			})
		return

	drone_accel = minf(1.48, drone_accel + dt * 0.42)
	var to_g: Vector2 = goal - global_position
	var dist: float = to_g.length()
	var dir: Vector2 = to_g.normalized() if dist > 1.0 else Vector2.RIGHT
	facing_angle = dir.angle()
	velocity = velocity.lerp(dir * (base_speed * drone_accel), 1.0 - exp(-8.5 * dt))

	if dist <= float(def["trigger_range"]):
		_start_drone_prime()


func _update_visual_nodes() -> void:
	if _body_pivot == null or _sprite == null:
		return
	var hidden_underground: bool = (archetype == "burrower" and (state == "burrowed" or state == "burrow_warn"))
	_body_pivot.visible = not hidden_underground
	if hidden_underground:
		return

	var stride_amp: float = clampf(move_speed_ratio, 0.0, 1.35)
	var hover_lift: float = -19.0 - sin(_anim_time * 9.5 + weave_seed) * 4.0 if is_flying else -absf(sin(anim_phase * 1.4)) * 2.8 * stride_amp
	var sink_y: float = burrow_progress * 22.0 if state == "burrow_dive" else 0.0
	var wobble: float = sin(_anim_time * 8.0 + weave_seed) * 0.08 if is_flying else sin(anim_phase * 1.4) * 0.065 * stride_amp

	var sx: float = _squash.x
	var sy: float = _squash.y
	if state == "prime":
		var throb: float = 1.0 + prime_progress * 0.34 + sin(_anim_time * 46.0) * 0.08
		sx *= throb
		sy *= throb
	elif state == "burrow_dive":
		sx *= 1.0 - burrow_progress * 0.3
		sy *= 1.0 - burrow_progress * 0.35

	_body_pivot.position = Vector2(0.0, hover_lift + sink_y)
	_body_pivot.rotation = wobble * facing_sign
	_body_pivot.scale = Vector2(sx * facing_sign, sy)

	if _shader_mat != null:
		var flash_ratio: float = clampf(hit_flash_timer / maxf(0.001, GameConfig.HIT_FLASH_DURATION), 0.0, 1.0)
		_shader_mat.set_shader_parameter("flash_amount", flash_ratio)
		_shader_mat.set_shader_parameter("mix_amount", 0.48)


func _draw() -> void:
	if archetype == "burrower":
		if state == "burrowed":
			var vib: Vector2 = Vector2(sin(_anim_time * 52.0 + weave_seed) * 2.0, cos(_anim_time * 46.0 + weave_seed) * 1.5)
			_draw_jagged_dirt_mound(vib, 16.0, 10.5)
			return
		if state == "burrow_warn":
			var r: float = lerpf(18.0, 40.0, burrow_progress)
			draw_circle(Vector2.ZERO, r, Color(0.85, 0.22, 0.25, 0.20))
			draw_arc(Vector2.ZERO, r, 0.0, TAU, 24, GameConfig.COL_OUTLINE, 5.2, true)
			draw_arc(Vector2.ZERO, r, 0.0, TAU, 24, GameConfig.COL_SPAWN_RED, 2.8, true)
			var vib_w: Vector2 = Vector2(sin(_anim_time * 68.0 + weave_seed) * (2.5 + burrow_progress * 3.5), cos(_anim_time * 60.0 + weave_seed) * 2.2)
			_draw_jagged_dirt_mound(vib_w, 18.0 + burrow_progress * 6.0, 12.0 + burrow_progress * 4.0)
			return

	# Ground drop shadow
	draw_circle(Vector2(0.0, radius * 0.72), radius * (0.72 if is_flying else 0.95), Color(0.043, 0.039, 0.047, 0.38))

	# 1. Animated Procedural Cartoon Insect Legs with thick black outlines under legless PNG sprites!
	if not is_flying:
		_draw_insect_legs()
	else:
		_draw_flapping_wings()

	# 2. Tactical Telegraphs & Elite Indicators
	if archetype == "charger" and state == "windup":
		var line_end: Vector2 = telegraph_dir * 270.0
		draw_line(Vector2.ZERO, line_end, Color(0.88, 0.22, 0.28, 0.40 + telegraph_progress * 0.35), 14.0, true)
		draw_line(Vector2.ZERO, line_end, Color(1.0, 0.88, 0.55, 0.85), 3.0, true)

	if elite_kind == "shielded":
		# Frontal curved bone shield blocking 80% of frontal damage!
		draw_arc(Vector2.ZERO, radius * 1.18, facing_angle - 0.82, facing_angle + 0.82, 16, GameConfig.COL_OUTLINE, 9.0, true)
		draw_arc(Vector2.ZERO, radius * 1.18, facing_angle - 0.78, facing_angle + 0.78, 16, GameConfig.COL_WARM_BONE, 4.2, true)

	if elite_kind == "sniper" and state == "aim":
		var s_end: Vector2 = Vector2(cos(sniper_angle), sin(sniper_angle)) * 560.0
		var col: Color = GameConfig.COL_AMBER_BRIGHT if sniper_aim_progress > 0.72 else GameConfig.COL_SPAWN_RED
		draw_dashed_line(Vector2(cos(sniper_angle), sin(sniper_angle)) * radius, s_end, col, 2.8, 12.0)

	if archetype == "drone" and state == "prime":
		var blast_r: float = float(GameData.ENEMIES["drone"]["blast_radius"])
		draw_circle(Vector2.ZERO, blast_r, Color(0.95, 0.24, 0.22, 0.14 + prime_progress * 0.18))
		draw_arc(Vector2.ZERO, blast_r, 0.0, TAU, 32, GameConfig.COL_SPAWN_RED, 3.2, true)

	# Compact elite health bar when damaged
	if (elite_kind != "" or archetype == "charger") and hp < max_hp:
		var bw: float = radius * 2.1
		var by: float = -radius - 22.0
		draw_rect(Rect2(-bw * 0.5 - 2.0, by - 2.0, bw + 4.0, 9.0), GameConfig.COL_OUTLINE, true)
		draw_rect(Rect2(-bw * 0.5, by, bw, 5.0), Color("#261c24"), true)
		draw_rect(Rect2(-bw * 0.5, by, bw * clampf(float(hp) / float(max_hp), 0.0, 1.0), 5.0), GameConfig.COL_FUNGAL_CRIMSON_HI, true)


func _draw_jagged_dirt_mound(off: Vector2, rx: float, ry: float) -> void:
	var mound: PackedVector2Array = PackedVector2Array([
		off + Vector2(-rx, 3.5),
		off + Vector2(-rx * 0.62, -ry * 0.85),
		off + Vector2(-rx * 0.12, -ry * 0.45),
		off + Vector2(rx * 0.22, -ry),
		off + Vector2(rx * 0.72, -ry * 0.65),
		off + Vector2(rx, 3.5),
		off + Vector2(rx * 0.45, ry * 0.55),
		off + Vector2(-rx * 0.45, ry * 0.55),
	])
	draw_colored_polygon(mound, Color("#5b412d"))
	var hi: PackedVector2Array = PackedVector2Array([
		off + Vector2(-rx * 0.48, -ry * 0.18),
		off + Vector2(rx * 0.14, -ry * 0.74),
		off + Vector2(rx * 0.46, -ry * 0.14),
	])
	draw_colored_polygon(hi, Color("#856347"))
	var closed: PackedVector2Array = mound.duplicate()
	closed.append(mound[0])
	draw_polyline(closed, GameConfig.COL_OUTLINE, 3.2, true)


func _draw_insect_legs() -> void:
	var legs: Array[Dictionary] = (
		CHARGER_LEGS if archetype == "charger" else (
			SPITTER_LEGS if archetype == "spitter" else (
				BURROWER_LEGS if archetype == "burrower" else SWARMER_LEGS
			)
		)
	)
	var inner_w: float = 4.4 if archetype == "charger" else 3.1
	var out_w: float = inner_w + 5.2
	var far_col: Color = Color("#5c1120") if archetype == "charger" else (Color("#26343e") if archetype == "spitter" else (Color("#4a3015") if archetype == "burrower" else Color("#59230b")))
	var near_col: Color = Color("#a8223a") if archetype == "charger" else (Color("#4a6273") if archetype == "spitter" else (Color("#96652f") if archetype == "burrower" else Color("#bf4d19")))
	var stride_amp: float = clampf(move_speed_ratio, 0.0, 1.45)
	var sc: float = 1.22 if elite_kind == "shielded" else (1.12 if elite_kind != "" else (0.76 if is_mini_splitter else 1.0))
	var flash_mix: float = 0.48 * clampf(hit_flash_timer / maxf(0.001, GameConfig.HIT_FLASH_DURATION), 0.0, 1.0)

	for leg in legs:
		var cyc: float = anim_phase * 1.4 + float(leg["ph"])
		var swing_x: float = sin(cyc) * float(leg["sx"]) * stride_amp
		var lift_y: float = maxf(0.0, cos(cyc)) * float(leg["ly"]) * stride_amp

		var hip: Vector2 = Vector2(float(leg["hx"]) * facing_sign, float(leg["hy"])) * sc
		var foot: Vector2 = Vector2((float(leg["fx"]) + swing_x) * facing_sign, float(leg["fy"]) - lift_y) * sc
		var knee: Vector2 = (hip + foot) * 0.5 + Vector2(float(leg["kbx"]) * facing_sign, -float(leg["kl"]) - lift_y * 0.3) * sc

		var pts: PackedVector2Array = PackedVector2Array([hip, knee, foot])
		var leg_fill: Color = (far_col if bool(leg["far"]) else near_col).lerp(Color.WHITE, flash_mix)
		draw_polyline(pts, GameConfig.COL_OUTLINE, out_w, true)
		draw_polyline(pts, leg_fill, inner_w, true)


func _draw_flapping_wings() -> void:
	var is_drone: bool = archetype == "drone"
	var hover_y: float = -19.0 - sin(_anim_time * 9.5 + weave_seed) * 4.0
	var flash_mix: float = 0.48 * clampf(hit_flash_timer / maxf(0.001, GameConfig.HIT_FLASH_DURATION), 0.0, 1.0)
	for idx in range(2):
		var flap: float = sin(wing_phase + (0.55 if idx == 0 else 0.0))
		var root: Vector2 = Vector2((-3.0 if idx == 0 else 3.0) * facing_sign, hover_y - (13.0 if idx == 0 else 9.0))
		var ang: float = (-2.2 if idx == 0 else -1.85) + flap * (0.58 if is_drone else 0.72)
		if facing_sign < 0.0:
			ang = PI - ang
		var tip: Vector2 = root + Vector2(cos(ang), sin(ang)) * (22.0 if idx == 0 else 25.0)
		var mid: Vector2 = (root + tip) * 0.5
		var base_col: Color = Color(0.95, 0.42, 0.48, 0.85) if is_drone else Color(1.0, 0.90, 0.68, 0.85)
		var col: Color = base_col.lerp(Color.WHITE, flash_mix)
		draw_line(root, tip, GameConfig.COL_OUTLINE, 12.0, true)
		draw_line(root, tip, col, 6.5, true)
		draw_circle(mid, 5.2, col)
