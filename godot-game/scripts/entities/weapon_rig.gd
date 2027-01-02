class_name WeaponRig
extends Node2D

signal attack_melee_hit(weapon_rig: WeaponRig, enemies_hit: Array, is_evolved: bool)
signal fire_ranged_projectile(weapon_rig: WeaponRig, muzzle_pos: Vector2, angle: float, is_evolved: bool)

var uid: int = 0
var weapon_id: String = "spine_shooter"
var tier: int = 1
var evolved: bool = false
var evolution_id: String = ""

var slot_angle: float = 0.0
var slot_world: Vector2 = Vector2.ZERO
var orbit_world: Vector2 = Vector2.ZERO
var orbit_vel: Vector2 = Vector2.ZERO

var aim_angle: float = 0.0
var has_target: bool = false
var cooldown_timer: float = 0.15
var sweep_dir: float = 1.0
var bob_time: float = 0.0

var is_attacking: bool = false
var lunge_offset: float = 0.0
var swing_angle_offset: float = 0.0
var recoil_offset: float = 0.0
var muzzle_flash_timer: float = 0.0
var saw_spin_angle: float = 0.0
var _hit_ids: Dictionary = {}

var _visual_pivot: Node2D
var _sprite: Sprite2D
var _trail: Line2D
var _trail_points: Array[Vector2] = []
var _attack_tween: Tween = null
var _recoil_tween: Tween = null

static var _weapon_textures: Dictionary = {}


func configure(p_uid: int, p_weapon_id: String, p_tier: int, start_world: Vector2) -> void:
	uid = p_uid
	weapon_id = p_weapon_id
	tier = clampi(p_tier, 1, 4)
	orbit_world = start_world
	slot_world = start_world
	global_position = start_world
	cooldown_timer = 0.12 + float(uid % 6) * 0.07
	sweep_dir = 1.0 if (uid % 2 == 0) else -1.0

	if _visual_pivot == null:
		_visual_pivot = Node2D.new()
		add_child(_visual_pivot)

	if _sprite == null:
		_sprite = Sprite2D.new()
		_visual_pivot.add_child(_sprite)

	if _trail == null:
		_trail = Line2D.new()
		_trail.top_level = true
		_trail.z_index = 6
		_trail.width = 18.0
		var w_curve: Curve = Curve.new()
		w_curve.add_point(Vector2(0.0, 0.05))
		w_curve.add_point(Vector2(0.65, 0.85))
		w_curve.add_point(Vector2(1.0, 1.0))
		_trail.width_curve = w_curve
		var grad: Gradient = Gradient.new()
		grad.colors = PackedColorArray([Color(1, 1, 1, 0.0), Color(1, 1, 1, 0.92), Color(1, 1, 0.96, 1.0)])
		_trail.gradient = grad
		_trail.joint_mode = Line2D.LINE_JOINT_ROUND
		_trail.end_cap_mode = Line2D.LINE_CAP_ROUND
		_trail.begin_cap_mode = Line2D.LINE_CAP_ROUND
		add_child(_trail)

	_refresh_visuals()


func evolve_to(p_evo_id: String) -> void:
	evolved = true
	evolution_id = p_evo_id
	_refresh_visuals()
	var tw: Tween = create_tween()
	tw.tween_property(_visual_pivot, "scale", Vector2(1.45, 1.45), 0.14).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(_visual_pivot, "scale", Vector2(1.16, 1.16), 0.18).set_trans(Tween.TRANS_QUAD)


func _refresh_visuals() -> void:
	var def: Dictionary = GameData.WEAPONS[weapon_id]
	var tex_path: String = str(def["sprite"])
	if not _weapon_textures.has(tex_path):
		_weapon_textures[tex_path] = load(tex_path)
	var tex: Texture2D = _weapon_textures[tex_path] as Texture2D
	_sprite.texture = tex
	var draw_size: float = float(def["draw_size"]) * (1.16 if evolved else 1.0)
	if tex != null:
		var sz: Vector2 = tex.get_size()
		var sc: float = draw_size / maxf(1.0, maxf(sz.x, sz.y))
		_sprite.scale = Vector2(sc, sc)
	_sprite.position = Vector2(4.0, 2.0 if weapon_id == "bone_scythe" else 0.0)
	if evolved and GameData.EVOLUTIONS.has(evolution_id):
		var evo_tint: Color = GameData.EVOLUTIONS[evolution_id]["tint"]
		_sprite.modulate = Color.WHITE.lerp(evo_tint, 0.35)
		var g: Gradient = Gradient.new()
		g.colors = PackedColorArray([Color(evo_tint.r, evo_tint.g, evo_tint.b, 0.0), Color(evo_tint.r, evo_tint.g, evo_tint.b, 0.9), Color(1, 1, 1, 1.0)])
		_trail.gradient = g
	else:
		_sprite.modulate = Color.WHITE
	queue_redraw()


func update_orbit_spring(dt: float, target_slot: Vector2, snap: bool = false) -> void:
	slot_world = target_slot
	bob_time += dt
	if snap or dt <= 0.0 or orbit_world.distance_squared_to(slot_world) > 240.0 * 240.0:
		orbit_world = slot_world
		orbit_vel = Vector2.ZERO
	else:
		var stiffness: float = 175.0
		var damping: float = 22.0
		var diff: Vector2 = slot_world - orbit_world
		orbit_vel += (diff * stiffness - orbit_vel * damping) * dt
		orbit_world += orbit_vel * dt
		var lag: Vector2 = orbit_world - slot_world
		if lag.length() > 38.0:
			orbit_world = slot_world + lag.normalized() * 38.0


func update_combat(dt: float, owner_pos: Vector2, owner_facing_sign: float, effective_range: float, effective_cooldown: float, attack_speed_mult: float, nearest_enemy: Node2D, all_enemies: Array) -> void:
	var def: Dictionary = GameData.WEAPONS[weapon_id]
	var is_melee: bool = str(def["kind"]) == "melee"

	if cooldown_timer > 0.0:
		cooldown_timer = maxf(0.0, cooldown_timer - dt)
	if muzzle_flash_timer > 0.0:
		muzzle_flash_timer = maxf(0.0, muzzle_flash_timer - dt)

	# Smooth shortest-angle aim interpolation (never abrupt snapping!)
	if is_instance_valid(nearest_enemy):
		has_target = true
		var from_pt: Vector2 = orbit_world if orbit_world.distance_squared_to(nearest_enemy.global_position) > 1200.0 else owner_pos
		var desired_angle: float = (nearest_enemy.global_position - from_pt).angle()
		var track_rate: float = 18.0 if not is_melee else 16.0
		aim_angle = lerp_angle(aim_angle, desired_angle, 1.0 - exp(-track_rate * dt))
	else:
		has_target = false
		var base_rest: float = 0.0 if owner_facing_sign >= 0.0 else PI
		var rest_angle: float = base_rest + sin(slot_angle) * 0.16 * owner_facing_sign
		aim_angle = lerp_angle(aim_angle, rest_angle, 1.0 - exp(-6.5 * dt))

	# Evolved Abyssal Chainsaw spins continuously with a lethal 360 blade aura!
	if evolved and evolution_id == "abyssal_chainsaw":
		saw_spin_angle += dt * 15.5
		if cooldown_timer <= 0.0 and is_instance_valid(nearest_enemy):
			cooldown_timer = effective_cooldown
			_hit_ids.clear()
			var hits: Array = _collect_enemies_in_circle(owner_pos, effective_range * 1.12, all_enemies)
			if not hits.is_empty():
				attack_melee_hit.emit(self, hits, true)
			_trigger_saw_surge_tween(attack_speed_mult)
	elif is_melee:
		if not is_attacking and cooldown_timer <= 0.0 and is_instance_valid(nearest_enemy):
			cooldown_timer = effective_cooldown
			_start_melee_attack_tween(owner_pos, nearest_enemy, effective_range, attack_speed_mult, all_enemies)
		elif is_attacking:
			_sample_melee_hitbox(owner_pos, effective_range, all_enemies)
	else:
		if cooldown_timer <= 0.0 and is_instance_valid(nearest_enemy):
			cooldown_timer = effective_cooldown
			_fire_ranged_shot(owner_pos, nearest_enemy)

	# Compute live display transform
	var bob_y: float = sin(bob_time * 4.2 + float(uid) * 1.7) * 2.4
	var base_pos: Vector2 = orbit_world + Vector2(0.0, bob_y)
	var final_angle: float = aim_angle + swing_angle_offset

	if evolved and evolution_id == "abyssal_chainsaw":
		var spin_r: float = 68.0 + lunge_offset
		global_position = owner_pos + Vector2(cos(saw_spin_angle), sin(saw_spin_angle)) * spin_r
		_visual_pivot.rotation = saw_spin_angle + PI * 0.5
		_visual_pivot.scale.y = 1.0
		_push_trail_point(global_position + Vector2(cos(saw_spin_angle), sin(saw_spin_angle)) * 22.0, 9)
	else:
		var dir_vec: Vector2 = Vector2(cos(final_angle), sin(final_angle))
		var offset_mag: float = lunge_offset - recoil_offset
		global_position = base_pos + dir_vec * offset_mag
		_visual_pivot.rotation = final_angle
		_visual_pivot.scale.y = -1.0 if cos(final_angle) < 0.0 else 1.0

		if is_melee and is_attacking:
			var tip: Vector2 = global_position + dir_vec * 28.0
			_push_trail_point(tip, 10)
		else:
			_fade_trail()

	queue_redraw()


func _trigger_saw_surge_tween(speed_mult: float) -> void:
	if _attack_tween != null and _attack_tween.is_valid():
		_attack_tween.kill()
	var dur: float = 0.16 / clampf(speed_mult, 1.0, 2.2)
	_attack_tween = create_tween()
	_attack_tween.tween_property(self, "lunge_offset", 26.0, dur * 0.45).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	_attack_tween.tween_property(self, "lunge_offset", 0.0, dur * 0.55).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN_OUT)


func _start_melee_attack_tween(owner_pos: Vector2, target: Node2D, effective_range: float, speed_mult: float, all_enemies: Array) -> void:
	var def: Dictionary = GameData.WEAPONS[weapon_id]
	var style: String = str(def.get("melee_style", "thrust"))
	var spd: float = clampf(speed_mult, 1.0, 2.2)

	is_attacking = true
	_hit_ids.clear()
	_trail_points.clear()
	sweep_dir = -sweep_dir
	aim_angle = (target.global_position - orbit_world).angle()

	if _attack_tween != null and _attack_tween.is_valid():
		_attack_tween.kill()
	_attack_tween = create_tween()

	if style == "sweep" or (evolved and evolution_id == "blood_cyclone_claws"):
		var half_arc: float = float(def.get("arc_span", deg_to_rad(155.0))) * 0.5
		if evolved:
			half_arc *= 1.25
		var start_off: float = -sweep_dir * (half_arc + 0.22)
		var end_off: float = sweep_dir * half_arc
		var windup_t: float = 0.062 / spd
		var slash_t: float = 0.125 / spd
		var recover_t: float = 0.135 / spd

		_attack_tween.tween_property(self, "swing_angle_offset", start_off, windup_t).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		_attack_tween.parallel().tween_property(self, "lunge_offset", 18.0, windup_t)
		_attack_tween.tween_callback(func() -> void:
			AudioManager.play_sfx("scythe_sweep" if style == "sweep" else "melee_swing")
			_sample_melee_hitbox(owner_pos, effective_range, all_enemies)
		)
		_attack_tween.tween_property(self, "swing_angle_offset", end_off, slash_t).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		_attack_tween.parallel().tween_property(self, "lunge_offset", clampf(effective_range * 0.38, 24.0, 56.0), slash_t).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		_attack_tween.tween_property(self, "swing_angle_offset", 0.0, recover_t).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN_OUT)
		_attack_tween.parallel().tween_property(self, "lunge_offset", 0.0, recover_t).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN_OUT)
		_attack_tween.tween_callback(func() -> void: is_attacking = false)
	else:
		# Thrust / Slash lunge straight into enemy body -> elastic return!
		var dist_to_target: float = orbit_world.distance_to(target.global_position)
		var lunge_dist: float = clampf(dist_to_target - 14.0, 32.0, maxf(46.0, effective_range - 8.0))
		var pull: float = -13.0 if style == "thrust" else -9.0
		var windup_t: float = (0.052 if style == "thrust" else 0.036) / spd
		var thrust_t: float = (0.105 if style == "thrust" else 0.082) / spd
		var recover_t: float = (0.135 if style == "thrust" else 0.105) / spd

		_attack_tween.tween_property(self, "lunge_offset", pull, windup_t).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		_attack_tween.tween_callback(func() -> void:
			AudioManager.play_sfx("melee_swing")
			_sample_melee_hitbox(owner_pos, effective_range, all_enemies)
		)
		_attack_tween.tween_property(self, "lunge_offset", lunge_dist, thrust_t).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		_attack_tween.tween_property(self, "lunge_offset", 0.0, recover_t).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN_OUT)
		_attack_tween.tween_callback(func() -> void: is_attacking = false)


func _sample_melee_hitbox(owner_pos: Vector2, effective_range: float, all_enemies: Array) -> void:
	if not is_attacking:
		return
	var def: Dictionary = GameData.WEAPONS[weapon_id]
	var style: String = str(def.get("melee_style", "thrust"))
	var hit_width: float = float(def.get("hit_width", 26.0)) * (1.28 if evolved else 1.0)
	var hits: Array = []

	if style == "sweep" or (evolved and evolution_id == "blood_cyclone_claws"):
		var half_arc: float = float(def.get("arc_span", deg_to_rad(160.0))) * 0.5 * (1.28 if evolved else 1.0)
		for e in all_enemies:
			if not is_instance_valid(e) or not e.is_targetable():
				continue
			var eid: int = e.get_instance_id()
			if _hit_ids.has(eid):
				continue
			var to_e: Vector2 = e.global_position - owner_pos
			var max_r: float = effective_range + e.radius
			if to_e.length_squared() > max_r * max_r:
				continue
			var angle_diff: float = absf(wrapf(to_e.angle() - aim_angle, -PI, PI))
			if to_e.length() <= hit_width + e.radius + 22.0 or angle_diff <= half_arc + 0.25:
				_hit_ids[eid] = true
				hits.append(e)
	else:
		var dir: Vector2 = Vector2(cos(aim_angle), sin(aim_angle))
		var tip: Vector2 = orbit_world + dir * maxf(lunge_offset + 28.0, effective_range * 0.72)
		for e in all_enemies:
			if not is_instance_valid(e) or not e.is_targetable():
				continue
			var eid: int = e.get_instance_id()
			if _hit_ids.has(eid):
				continue
			var closest: Vector2 = Geometry2D.get_closest_point_to_segment(e.global_position, orbit_world, tip)
			var seg_r: float = hit_width + e.radius
			if e.global_position.distance_squared_to(closest) <= seg_r * seg_r or e.global_position.distance_squared_to(owner_pos) <= (seg_r + 18.0) * (seg_r + 18.0):
				_hit_ids[eid] = true
				hits.append(e)

	if not hits.is_empty():
		attack_melee_hit.emit(self, hits, evolved)


func _collect_enemies_in_circle(center: Vector2, rad: float, all_enemies: Array) -> Array:
	var hits: Array = []
	for e in all_enemies:
		if not is_instance_valid(e) or not e.is_targetable():
			continue
		var reach: float = rad + e.radius
		if center.distance_squared_to(e.global_position) <= reach * reach:
			hits.append(e)
	return hits


func _fire_ranged_shot(owner_pos: Vector2, target: Node2D) -> void:
	var from_pt: Vector2 = orbit_world if orbit_world.distance_squared_to(target.global_position) > 1200.0 else owner_pos
	var fire_angle: float = (target.global_position - from_pt).angle()
	aim_angle = lerp_angle(aim_angle, fire_angle, 0.78)
	muzzle_flash_timer = 0.08

	if _recoil_tween != null and _recoil_tween.is_valid():
		_recoil_tween.kill()
	recoil_offset = 13.5
	_recoil_tween = create_tween()
	_recoil_tween.tween_property(self, "recoil_offset", 0.0, 0.16).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

	var muzzle: Vector2 = get_muzzle_world_pos(fire_angle)
	fire_ranged_projectile.emit(self, muzzle, fire_angle, evolved)


func get_muzzle_world_pos(angle: float = aim_angle) -> Vector2:
	var def: Dictionary = GameData.WEAPONS[weapon_id]
	var local_m: Vector2 = def.get("muzzle_local", Vector2(28.0, 0.0))
	var flip_y: float = -1.0 if cos(angle) < 0.0 else 1.0
	var rotated: Vector2 = Vector2(local_m.x, local_m.y * flip_y).rotated(angle)
	var bob_y: float = sin(bob_time * 4.2 + float(uid) * 1.7) * 2.4
	return orbit_world + Vector2(0.0, bob_y) + rotated


func _push_trail_point(pt: Vector2, max_pts: int) -> void:
	_trail_points.append(pt)
	while _trail_points.size() > max_pts:
		_trail_points.pop_front()
	_trail.points = PackedVector2Array(_trail_points)


func _fade_trail() -> void:
	if _trail_points.size() > 0:
		_trail_points.pop_front()
		_trail.points = PackedVector2Array(_trail_points)


func _draw() -> void:
	# Rarity tier dot (Tier 2+) or Golden Evolution Star pip
	if evolved:
		draw_circle(Vector2(-8.0, 12.0), 6.2, GameConfig.COL_OUTLINE)
		draw_circle(Vector2(-8.0, 12.0), 4.0, GameConfig.COL_AMBER_BRIGHT)
	elif tier >= 2:
		var tc: Color = GameConfig.TIER_COLORS[clampi(tier - 1, 0, 3)]
		draw_circle(Vector2(-8.0, 12.0), 5.6, GameConfig.COL_OUTLINE)
		draw_circle(Vector2(-8.0, 12.0), 3.6, tc)

	# Crisp cartoon muzzle flash at exact barrel tip
	if muzzle_flash_timer > 0.001:
		var def: Dictionary = GameData.WEAPONS[weapon_id]
		var local_m: Vector2 = def.get("muzzle_local", Vector2(28.0, 0.0))
		var flip_y: float = -1.0 if cos(aim_angle) < 0.0 else 1.0
		var pos: Vector2 = Vector2(local_m.x, local_m.y * flip_y).rotated(aim_angle)
		var r: float = 9.0 * (muzzle_flash_timer / 0.08) + 4.0
		var col: Color = GameConfig.COL_EMBER_BRIGHT if weapon_id == "ember_launcher" else (GameConfig.COL_VENOM_BRIGHT if weapon_id == "venom_wand" else Color.WHITE)
		draw_circle(pos, r + 2.5, GameConfig.COL_OUTLINE)
		draw_circle(pos, r, col)
