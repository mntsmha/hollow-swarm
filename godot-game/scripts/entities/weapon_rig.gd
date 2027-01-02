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
var attack_phase: String = "idle" # idle, windup, slash, recover
var lunge_offset: float = 0.0
var recoil_offset: float = 0.0
var muzzle_flash_timer: float = 0.0
var saw_spin_angle: float = 0.0

# Smooth circular sweep arc state (for Bone Scythe & Blood Cyclone Claws)
var _sweep_progress: float = 0.0 # 0..1 during active slash
var _sweep_fade: float = 0.0 # 1..0 during recovery fade
var _sweep_attack_angle: float = 0.0
var _sweep_half_arc: float = 1.4
var _sweep_radius: float = 68.0
var _sweep_cur_angle: float = 0.0
var _sweep_start_angle: float = 0.0
var _sweep_end_angle: float = 0.0
var _sweep_anchor: Vector2 = Vector2.ZERO
var _sweep_blend_pos: float = 0.0 # 0 = orbit_world, 1 = circular sweep pos

var _hit_ids: Dictionary = {}

var _visual_pivot: Node2D
var _sprite: Sprite2D
var _crescent_line: Line2D
var _crescent_rim: Line2D
var _attack_tween: Tween = null
var _recoil_tween: Tween = null

static var _weapon_textures: Dictionary = {}


func configure(p_uid: int, p_weapon_id: String, p_tier: int, start_world: Vector2) -> void:
	uid = p_uid
	weapon_id = p_weapon_id
	tier = clampi(p_tier, 1, 4)
	orbit_world = start_world
	slot_world = start_world
	_sweep_anchor = start_world
	global_position = start_world
	cooldown_timer = 0.12 + float(uid % 6) * 0.07
	sweep_dir = 1.0 if (uid % 2 == 0) else -1.0

	if _visual_pivot == null:
		_visual_pivot = Node2D.new()
		add_child(_visual_pivot)

	if _sprite == null:
		_sprite = Sprite2D.new()
		_visual_pivot.add_child(_sprite)

	# Smooth high-resolution tapered crescent slash arc (Line2D with Curve + Gradient, NEVER a jagged boomerang!)
	if _crescent_line == null:
		_crescent_line = Line2D.new()
		_crescent_line.top_level = true
		_crescent_line.z_index = 9
		_crescent_line.width = 24.0
		_crescent_line.antialiased = true
		_crescent_line.joint_mode = Line2D.LINE_JOINT_ROUND
		_crescent_line.begin_cap_mode = Line2D.LINE_CAP_ROUND
		_crescent_line.end_cap_mode = Line2D.LINE_CAP_ROUND
		var w_curve: Curve = Curve.new()
		w_curve.add_point(Vector2(0.0, 0.0))
		w_curve.add_point(Vector2(0.35, 0.42))
		w_curve.add_point(Vector2(0.78, 1.0))
		w_curve.add_point(Vector2(0.95, 0.72))
		w_curve.add_point(Vector2(1.0, 0.18))
		_crescent_line.width_curve = w_curve
		add_child(_crescent_line)

	if _crescent_rim == null:
		_crescent_rim = Line2D.new()
		_crescent_rim.top_level = true
		_crescent_rim.z_index = 10
		_crescent_rim.width = 6.5
		_crescent_rim.antialiased = true
		_crescent_rim.joint_mode = Line2D.LINE_JOINT_ROUND
		_crescent_rim.begin_cap_mode = Line2D.LINE_CAP_ROUND
		_crescent_rim.end_cap_mode = Line2D.LINE_CAP_ROUND
		var rim_curve: Curve = Curve.new()
		rim_curve.add_point(Vector2(0.0, 0.0))
		rim_curve.add_point(Vector2(0.55, 0.75))
		rim_curve.add_point(Vector2(0.90, 1.0))
		rim_curve.add_point(Vector2(1.0, 0.25))
		_crescent_rim.width_curve = rim_curve
		add_child(_crescent_rim)

	_refresh_visuals()


func evolve_to(p_evo_id: String) -> void:
	evolved = true
	evolution_id = p_evo_id
	_refresh_visuals()
	var tw: Tween = create_tween()
	tw.tween_property(_visual_pivot, "scale", Vector2(1.42, 1.42), 0.14).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(_visual_pivot, "scale", Vector2(1.14, 1.14), 0.18).set_trans(Tween.TRANS_QUAD)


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
	_sprite.position = Vector2(4.0, 4.0 if weapon_id == "bone_scythe" else 0.0)

	var grad_main: Gradient = Gradient.new()
	var grad_rim: Gradient = Gradient.new()
	if evolved and GameData.EVOLUTIONS.has(evolution_id):
		var evo_tint: Color = GameData.EVOLUTIONS[evolution_id]["tint"]
		_sprite.modulate = Color.WHITE.lerp(evo_tint, 0.34)
		grad_main.offsets = PackedFloat32Array([0.0, 0.45, 0.85, 1.0])
		grad_main.colors = PackedColorArray([
			Color(evo_tint.r, evo_tint.g, evo_tint.b, 0.0),
			Color(evo_tint.r, evo_tint.g, evo_tint.b, 0.46),
			Color(1.0, 1.0, 1.0, 0.86),
			Color(1.0, 1.0, 1.0, 0.94),
		])
		grad_rim.offsets = PackedFloat32Array([0.0, 0.55, 1.0])
		grad_rim.colors = PackedColorArray([Color(1, 1, 1, 0.0), Color(1, 1, 1, 0.80), Color(1, 1, 0.96, 0.98)])
	else:
		_sprite.modulate = Color.WHITE
		grad_main.offsets = PackedFloat32Array([0.0, 0.40, 0.82, 1.0])
		grad_main.colors = PackedColorArray([
			Color(1.0, 0.98, 0.94, 0.0),
			Color(1.0, 0.98, 0.94, 0.36),
			Color(1.0, 0.99, 0.96, 0.78),
			Color(1.0, 1.0, 0.98, 0.92),
		])
		grad_rim.offsets = PackedFloat32Array([0.0, 0.50, 1.0])
		grad_rim.colors = PackedColorArray([
			Color(1.0, 1.0, 1.0, 0.0),
			Color(1.0, 1.0, 0.98, 0.75),
			Color(1.0, 1.0, 1.0, 0.98),
		])
	_crescent_line.gradient = grad_main
	_crescent_rim.gradient = grad_rim
	queue_redraw()


func update_orbit_spring(dt: float, target_slot: Vector2, snap: bool = false) -> void:
	slot_world = target_slot
	bob_time += dt
	if snap or dt <= 0.0 or orbit_world.distance_squared_to(slot_world) > 240.0 * 240.0:
		orbit_world = slot_world
		orbit_vel = Vector2.ZERO
	else:
		var stiffness: float = 165.0
		var damping: float = 21.0
		var diff: Vector2 = slot_world - orbit_world
		orbit_vel += (diff * stiffness - orbit_vel * damping) * dt
		orbit_world += orbit_vel * dt
		var lag: Vector2 = orbit_world - slot_world
		if lag.length() > 36.0:
			orbit_world = slot_world + lag.normalized() * 36.0


func _is_sweep_weapon() -> bool:
	var def: Dictionary = GameData.WEAPONS[weapon_id]
	return str(def.get("melee_style", "")) == "sweep" or (evolved and evolution_id == "blood_cyclone_claws")


func update_combat(dt: float, owner_pos: Vector2, owner_facing_sign: float, effective_range: float, effective_cooldown: float, attack_speed_mult: float, nearest_enemy: Node2D, all_enemies: Array) -> void:
	var def: Dictionary = GameData.WEAPONS[weapon_id]
	var is_melee: bool = str(def["kind"]) == "melee"
	_sweep_anchor = owner_pos

	if cooldown_timer > 0.0:
		cooldown_timer = maxf(0.0, cooldown_timer - dt)
	if muzzle_flash_timer > 0.0:
		muzzle_flash_timer = maxf(0.0, muzzle_flash_timer - dt)

	# Silky shortest-angle aim interpolation via lerp_angle
	if is_instance_valid(nearest_enemy):
		has_target = true
		var from_pt: Vector2 = orbit_world if orbit_world.distance_squared_to(nearest_enemy.global_position) > 1200.0 else owner_pos
		var desired_angle: float = (nearest_enemy.global_position - from_pt).angle()
		var track_rate: float = 15.0 if not is_melee else 14.0
		aim_angle = lerp_angle(aim_angle, desired_angle, 1.0 - exp(-track_rate * dt))
	else:
		has_target = false
		var base_rest: float = 0.0 if owner_facing_sign >= 0.0 else PI
		var rest_angle: float = base_rest + sin(slot_angle) * 0.16 * owner_facing_sign
		aim_angle = lerp_angle(aim_angle, rest_angle, 1.0 - exp(-6.5 * dt))

	# Trigger attacks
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
		elif is_attacking and attack_phase == "slash":
			_sample_melee_hitbox(owner_pos, effective_range, all_enemies)
	else:
		if cooldown_timer <= 0.0 and is_instance_valid(nearest_enemy):
			cooldown_timer = effective_cooldown
			_fire_ranged_shot(owner_pos, nearest_enemy)

	# Compute live Brotato display transform
	var bob_y: float = sin(bob_time * 4.2 + float(uid) * 1.7) * 2.4
	var base_pos: Vector2 = orbit_world + Vector2(0.0, bob_y)

	if evolved and evolution_id == "abyssal_chainsaw":
		var spin_r: float = 68.0 + lunge_offset
		global_position = owner_pos + Vector2(cos(saw_spin_angle), sin(saw_spin_angle)) * spin_r
		_visual_pivot.rotation = saw_spin_angle + PI * 0.5
		_visual_pivot.scale.y = 1.0
		_update_crescent_arc(owner_pos, saw_spin_angle, saw_spin_angle - 1.6, spin_r + 18.0, 0.85)
	elif is_melee and _is_sweep_weapon() and is_attacking:
		var arc_pos: Vector2 = owner_pos + Vector2(cos(_sweep_cur_angle), sin(_sweep_cur_angle)) * _sweep_radius
		global_position = base_pos.lerp(arc_pos, _sweep_blend_pos)
		var blade_rot: float = _sweep_cur_angle + sweep_dir * 0.24 * _sweep_progress
		_visual_pivot.rotation = lerp_angle(aim_angle, blade_rot, _sweep_blend_pos)
		_visual_pivot.scale.y = -1.0 if sweep_dir < 0.0 else 1.0

		if attack_phase == "slash":
			var swept: float = absf(_sweep_cur_angle - _sweep_start_angle)
			var max_span: float = minf(swept, _sweep_half_arc * 1.38) * (1.0 - _sweep_progress * 0.22)
			var tail_a: float = _sweep_cur_angle - sweep_dir * max_span
			var alpha: float = clampf(_sweep_progress / 0.14, 0.0, 1.0) * (1.0 - maxf(0.0, _sweep_progress - 0.78) / 0.22 * 0.25)
			_update_crescent_arc(owner_pos, _sweep_cur_angle, tail_a, _sweep_radius + 20.0, alpha)
		elif attack_phase == "recover" and _sweep_fade > 0.02:
			var tail_a: float = _sweep_end_angle - sweep_dir * (_sweep_half_arc * 0.75 * _sweep_fade)
			_update_crescent_arc(owner_pos, _sweep_end_angle, tail_a, _sweep_radius + 20.0, _sweep_fade * 0.65)
		else:
			_clear_crescent()
	else:
		var dir_vec: Vector2 = Vector2(cos(aim_angle), sin(aim_angle))
		var offset_mag: float = lunge_offset - recoil_offset
		global_position = base_pos + dir_vec * offset_mag
		_visual_pivot.rotation = aim_angle
		_visual_pivot.scale.y = -1.0 if cos(aim_angle) < 0.0 else 1.0

		if is_melee and is_attacking and attack_phase == "slash" and lunge_offset > 6.0:
			var tip_pos: Vector2 = global_position + dir_vec * 22.0
			var tail_pos: Vector2 = tip_pos - dir_vec * clampf(lunge_offset * 0.85, 16.0, 42.0)
			_update_thrust_glint(tail_pos, tip_pos, 0.82)
		else:
			_clear_crescent()

	queue_redraw()


func _update_crescent_arc(center: Vector2, head_angle: float, tail_angle: float, arc_radius: float, alpha: float) -> void:
	var span: float = head_angle - tail_angle
	if absf(span) < 0.08 or alpha <= 0.02:
		_clear_crescent()
		return
	var steps: int = 16
	var main_pts: PackedVector2Array = PackedVector2Array()
	var rim_pts: PackedVector2Array = PackedVector2Array()
	for i in range(steps + 1):
		var t: float = float(i) / float(steps)
		var a: float = tail_angle + span * t
		var r_main: float = arc_radius - (1.0 - t) * 5.0
		var r_rim: float = r_main + 6.5
		main_pts.append(center + Vector2(cos(a) * r_main, sin(a) * r_main))
		rim_pts.append(center + Vector2(cos(a) * r_rim, sin(a) * r_rim))
	_crescent_line.width = 24.0
	_crescent_line.points = main_pts
	_crescent_line.modulate.a = clampf(alpha, 0.0, 1.0)
	_crescent_rim.points = rim_pts
	_crescent_rim.modulate.a = clampf(alpha, 0.0, 1.0)


func _update_thrust_glint(tail_pos: Vector2, tip_pos: Vector2, alpha: float) -> void:
	var pts: PackedVector2Array = PackedVector2Array()
	for i in range(7):
		pts.append(tail_pos.lerp(tip_pos, float(i) / 6.0))
	_crescent_line.width = 11.0
	_crescent_line.points = pts
	_crescent_line.modulate.a = clampf(alpha, 0.0, 1.0)
	_crescent_rim.points = PackedVector2Array()


func _clear_crescent() -> void:
	if _crescent_line != null and _crescent_line.points.size() > 0:
		_crescent_line.points = PackedVector2Array()
	if _crescent_rim != null and _crescent_rim.points.size() > 0:
		_crescent_rim.points = PackedVector2Array()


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
	attack_phase = "windup"
	_hit_ids.clear()
	sweep_dir = -sweep_dir
	aim_angle = (target.global_position - owner_pos).angle()

	if _attack_tween != null and _attack_tween.is_valid():
		_attack_tween.kill()
	_attack_tween = create_tween()

	if _is_sweep_weapon():
		_sweep_attack_angle = aim_angle
		_sweep_half_arc = float(def.get("arc_span", deg_to_rad(158.0))) * 0.5 * (1.22 if evolved else 1.0)
		_sweep_radius = clampf(effective_range * 0.58, 52.0, 86.0)
		_sweep_start_angle = _sweep_attack_angle - sweep_dir * (_sweep_half_arc + 0.24)
		_sweep_end_angle = _sweep_attack_angle + sweep_dir * _sweep_half_arc
		_sweep_cur_angle = _sweep_start_angle
		_sweep_progress = 0.0
		_sweep_fade = 0.0
		_sweep_blend_pos = 0.0

		var windup_t: float = 0.072 / spd
		var slash_t: float = 0.145 / spd
		var recover_t: float = 0.155 / spd

		# 1. Anticipation pullback into sweep start position
		_attack_tween.tween_property(self, "_sweep_blend_pos", 1.0, windup_t).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		# 2. Fast smooth circular slash with blade-locked crescent arc
		_attack_tween.tween_callback(func() -> void:
			attack_phase = "slash"
			AudioManager.play_sfx("scythe_sweep" if style == "sweep" else "melee_swing")
			_sample_melee_hitbox(_sweep_anchor, effective_range, all_enemies)
		)
		_attack_tween.tween_property(self, "_sweep_cur_angle", _sweep_end_angle, slash_t).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		_attack_tween.parallel().tween_property(self, "_sweep_progress", 1.0, slash_t).set_trans(Tween.TRANS_LINEAR)
		# 3. Elastic return to floating orbit while crescent fades cleanly
		_attack_tween.tween_callback(func() -> void:
			attack_phase = "recover"
			_sweep_fade = 1.0
		)
		_attack_tween.tween_property(self, "_sweep_blend_pos", 0.0, recover_t).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN_OUT)
		_attack_tween.parallel().tween_property(self, "_sweep_fade", 0.0, recover_t * 0.65).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		_attack_tween.tween_callback(func() -> void:
			is_attacking = false
			attack_phase = "idle"
			_clear_crescent()
		)
	else:
		# Thrust / Claw: quick anticipation pullback -> Ease-Out Cubic lunge -> elastic return
		var dist_to_target: float = orbit_world.distance_to(target.global_position)
		var lunge_dist: float = clampf(dist_to_target - 12.0, 34.0, maxf(48.0, effective_range - 8.0))
		var pull: float = -14.0 if style == "thrust" else -10.0
		var windup_t: float = (0.055 if style == "thrust" else 0.040) / spd
		var thrust_t: float = (0.105 if style == "thrust" else 0.085) / spd
		var recover_t: float = (0.140 if style == "thrust" else 0.110) / spd

		_attack_tween.tween_property(self, "lunge_offset", pull, windup_t).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		_attack_tween.tween_callback(func() -> void:
			attack_phase = "slash"
			AudioManager.play_sfx("melee_swing")
			_sample_melee_hitbox(_sweep_anchor, effective_range, all_enemies)
		)
		_attack_tween.tween_property(self, "lunge_offset", lunge_dist, thrust_t).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		_attack_tween.tween_callback(func() -> void: attack_phase = "recover")
		_attack_tween.tween_property(self, "lunge_offset", 0.0, recover_t).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		_attack_tween.tween_callback(func() -> void:
			is_attacking = false
			attack_phase = "idle"
			_clear_crescent()
		)


func _sample_melee_hitbox(owner_pos: Vector2, effective_range: float, all_enemies: Array) -> void:
	if not is_attacking:
		return
	var def: Dictionary = GameData.WEAPONS[weapon_id]
	var hit_width: float = float(def.get("hit_width", 26.0)) * (1.28 if evolved else 1.0)
	var hits: Array = []

	if _is_sweep_weapon():
		var half_arc: float = _sweep_half_arc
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
			var angle_diff: float = absf(wrapf(to_e.angle() - _sweep_attack_angle, -PI, PI))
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
	aim_angle = lerp_angle(aim_angle, fire_angle, 0.80)
	muzzle_flash_timer = 0.072

	if _recoil_tween != null and _recoil_tween.is_valid():
		_recoil_tween.kill()
	recoil_offset = 14.0
	_recoil_tween = create_tween()
	_recoil_tween.tween_property(self, "recoil_offset", 0.0, 0.17).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

	var muzzle: Vector2 = get_muzzle_world_pos(fire_angle)
	fire_ranged_projectile.emit(self, muzzle, fire_angle, evolved)


func get_muzzle_world_pos(angle: float = aim_angle) -> Vector2:
	var def: Dictionary = GameData.WEAPONS[weapon_id]
	var local_m: Vector2 = def.get("muzzle_local", Vector2(28.0, 0.0))
	var flip_y: float = -1.0 if cos(angle) < 0.0 else 1.0
	var rotated: Vector2 = Vector2(local_m.x, local_m.y * flip_y).rotated(angle)
	var bob_y: float = sin(bob_time * 4.2 + float(uid) * 1.7) * 2.4
	return orbit_world + Vector2(0.0, bob_y) + rotated


func _draw() -> void:
	# Rarity tier dot (Tier 2+) or Golden Evolution pip
	if evolved:
		draw_circle(Vector2(-8.0, 12.0), 6.0, GameConfig.COL_OUTLINE)
		draw_circle(Vector2(-8.0, 12.0), 3.8, GameConfig.COL_AMBER_BRIGHT)
	elif tier >= 2:
		var tc: Color = GameConfig.TIER_COLORS[clampi(tier - 1, 0, 3)]
		draw_circle(Vector2(-8.0, 12.0), 5.4, GameConfig.COL_OUTLINE)
		draw_circle(Vector2(-8.0, 12.0), 3.4, tc)

	# Crisp weapon-specific cartoon muzzle flash at exact barrel tip
	if muzzle_flash_timer > 0.001:
		var def: Dictionary = GameData.WEAPONS[weapon_id]
		var local_m: Vector2 = def.get("muzzle_local", Vector2(28.0, 0.0))
		var flip_y: float = -1.0 if cos(aim_angle) < 0.0 else 1.0
		var pos: Vector2 = Vector2(local_m.x, local_m.y * flip_y).rotated(aim_angle)
		var f_t: float = clampf(muzzle_flash_timer / 0.072, 0.0, 1.0)
		var sc: float = 0.65 + 0.55 * f_t

		if weapon_id == "ember_launcher":
			var r: float = 8.0 * sc
			var star: PackedVector2Array = PackedVector2Array()
			for k in range(8):
				var a: float = (float(k) / 8.0) * TAU + aim_angle
				var rad: float = r * (1.28 if (k % 2 == 0) else 0.56)
				star.append(pos + Vector2(cos(a) * rad, sin(a) * rad))
			draw_colored_polygon(star, GameConfig.COL_EMBER_BRIGHT)
			var cs: PackedVector2Array = star.duplicate()
			cs.append(star[0])
			draw_polyline(cs, GameConfig.COL_OUTLINE, 2.6, true)
			draw_circle(pos, r * 0.42, Color.WHITE)
		elif weapon_id == "venom_wand":
			var r: float = 6.8 * sc
			draw_circle(pos, r + 2.4, GameConfig.COL_OUTLINE)
			draw_circle(pos, r, GameConfig.COL_VENOM_BRIGHT)
			draw_circle(pos, r * 0.45, Color.WHITE)
		else:
			# Crisp bone bow release chevron flash
			var r: float = 6.4 * sc
			var dir: Vector2 = Vector2(cos(aim_angle), sin(aim_angle))
			var perp: Vector2 = Vector2(-dir.y, dir.x)
			var chev: PackedVector2Array = PackedVector2Array([
				pos + dir * (r * 1.45),
				pos + dir * (r * 0.15) - perp * (r * 0.85),
				pos + dir * (r * 0.45),
				pos + dir * (r * 0.15) + perp * (r * 0.85),
			])
			draw_colored_polygon(chev, GameConfig.COL_WARM_BONE)
			var cc: PackedVector2Array = chev.duplicate()
			cc.append(chev[0])
			draw_polyline(cc, GameConfig.COL_OUTLINE, 2.4, true)
