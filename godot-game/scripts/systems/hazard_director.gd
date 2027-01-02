class_name HazardDirector
extends Node2D

signal meteor_impacted(pos: Vector2, radius: float, damage: int, is_fire: bool)
signal beam_tick_hit(pos: Vector2, radius: float, damage: int)
signal beam_spark_requested(pos: Vector2)

var meteors: Array[Dictionary] = []
var scorch_points: Array[Dictionary] = []
var burrow_fissures: Array[Dictionary] = []

var beam_phase: String = "inactive" # inactive, cooldown, telegraph, active
var beam_pos: Vector2 = GameConfig.ARENA_CENTER
var beam_radius: float = 25.0
var beam_timer: float = 0.0
var beam_phase_dur: float = 1.0
var beam_track_speed: float = 165.0
var beam_tick_damage: int = 12
var beam_damage_timer: float = 0.0
var beam_scorch_timer: float = 0.0
var beam_sfx_timer: float = 0.0

var _meteors_enabled: bool = false
var _beam_enabled: bool = false
var _is_coop: bool = false
var _wave_number: int = 1
var _meteor_spawn_timer: float = 2.4


func _ready() -> void:
	z_index = 14


func configure_for_wave(wave_def: Dictionary, is_coop: bool) -> void:
	clear_all()
	_wave_number = int(wave_def.get("wave", 1))
	_is_coop = is_coop
	_meteors_enabled = bool(wave_def.get("meteors", false))
	_beam_enabled = bool(wave_def.get("beam", false))
	var tempo: float = GameConfig.COOP_HAZARD_TEMPO_MULT if is_coop else 1.0
	if _meteors_enabled:
		_meteor_spawn_timer = randf_range(1.6, 2.3) * tempo
	if _beam_enabled:
		beam_phase = "cooldown"
		beam_timer = 4.0 * tempo
		beam_phase_dur = beam_timer
		beam_track_speed = minf(198.0, 164.0 + float(maxi(0, _wave_number - 4)) * 5.0) * (1.08 if is_coop else 1.0)
		beam_tick_damage = 12 + maxi(0, _wave_number - 4)
	else:
		beam_phase = "inactive"


func clear_all() -> void:
	meteors.clear()
	scorch_points.clear()
	burrow_fissures.clear()
	beam_phase = "inactive"
	beam_timer = 0.0
	queue_redraw()


func add_burrow_fissure(from_pt: Vector2, to_pt: Vector2) -> void:
	var seg_vec: Vector2 = to_pt - from_pt
	var ang: float = seg_vec.angle() if seg_vec.length_squared() > 1.0 else randf() * TAU
	var mid: Vector2 = (from_pt + to_pt) * 0.5
	burrow_fissures.append({
		"pos": to_pt,
		"mid": mid,
		"angle": ang,
		"rx": randf_range(10.0, 15.0),
		"ry": randf_range(6.5, 9.5),
		"seed": randf() * TAU,
		"life": 2.1,
		"max_life": 2.1,
	})
	if burrow_fissures.size() > 26:
		burrow_fissures.pop_front()


func step_hazards(dt: float, players: Array) -> void:
	# Decay scorch trail & burrow dirt clods
	for i in range(scorch_points.size() - 1, -1, -1):
		scorch_points[i]["life"] = float(scorch_points[i]["life"]) - dt
		if float(scorch_points[i]["life"]) <= 0.0:
			scorch_points.remove_at(i)
	for i in range(burrow_fissures.size() - 1, -1, -1):
		burrow_fissures[i]["life"] = float(burrow_fissures[i]["life"]) - dt
		if float(burrow_fissures[i]["life"]) <= 0.0:
			burrow_fissures.remove_at(i)

	var tempo: float = GameConfig.COOP_HAZARD_TEMPO_MULT if _is_coop else 1.0
	var extra: int = maxi(0, _wave_number - 5)

	# 1. Sky Meteors (1.4s telegraph + visible rock/fireball descending from top)
	if _meteors_enabled:
		_meteor_spawn_timer -= dt
		if _meteor_spawn_timer <= 0.0:
			_meteor_spawn_timer = randf_range(maxf(1.9, 2.8 - float(extra) * 0.12), maxf(2.9, 3.8 - float(extra) * 0.14)) * tempo
			var cnt: int = randi_range(1, mini(3, 2 + int(extra / 2))) + (1 if _is_coop else 0)
			_spawn_meteor_volley(cnt, players, extra)

	for i in range(meteors.size() - 1, -1, -1):
		var m: Dictionary = meteors[i]
		m["elapsed"] = float(m["elapsed"]) + dt
		if float(m["elapsed"]) >= float(m["duration"]):
			var pos: Vector2 = m["pos"]
			var rad: float = float(m["radius"])
			var dmg: int = int(m["damage"])
			var is_fire: bool = bool(m["is_fire"])
			meteors.remove_at(i)
			meteor_impacted.emit(pos, rad, dmg, is_fire)

	# 2. Tracking Ceiling Laser Beam
	if _beam_enabled and beam_phase != "inactive":
		_step_beam(dt, players, tempo)

	queue_redraw()


func _pick_target_player(players: Array, ref_pos: Vector2 = Vector2.INF) -> PlayerActor:
	var vis: Array = []
	var alive_all: Array = []
	for p in players:
		if is_instance_valid(p) and p.is_alive() and not p.is_clone:
			alive_all.append(p)
			if not p.is_stealthed():
				vis.append(p)
	var pool: Array = vis if not vis.is_empty() else alive_all
	if pool.is_empty():
		return null
	if pool.size() == 1 or ref_pos == Vector2.INF:
		return pool[randi() % pool.size()]
	var best: PlayerActor = pool[0]
	var best_d: float = ref_pos.distance_squared_to(best.global_position)
	for i in range(1, pool.size()):
		var d: float = ref_pos.distance_squared_to(pool[i].global_position)
		if d < best_d:
			best_d = d
			best = pool[i]
	return best


func _spawn_meteor_volley(count: int, players: Array, extra: int) -> void:
	var rad: float = 47.0
	var pad: float = rad + 22.0
	for i in range(count):
		var target: PlayerActor = _pick_target_player(players)
		var pos: Vector2 = GameConfig.ARENA_CENTER
		if target != null:
			if i == 0:
				var lead: float = randf_range(0.28, 0.56)
				pos = target.global_position + target.velocity * lead + Vector2.from_angle(randf() * TAU) * randf_range(12.0, 58.0)
			else:
				pos = target.global_position + Vector2.from_angle(randf() * TAU) * randf_range(85.0, 225.0)
		pos = Vector2(
			clampf(pos.x, GameConfig.ARENA_LEFT + pad, GameConfig.ARENA_RIGHT - pad),
			clampf(pos.y, GameConfig.ARENA_TOP + pad, GameConfig.ARENA_BOTTOM - pad)
		)
		var is_fire: bool = randf() < 0.52
		meteors.append({
			"pos": pos,
			"radius": rad,
			"is_fire": is_fire,
			"damage": (24 if is_fire else 20) + extra * 2,
			"elapsed": 0.0,
			"duration": 1.40,
		})
	if count > 0:
		AudioManager.play_sfx("meteor_warn")


func _step_beam(dt: float, players: Array, tempo: float) -> void:
	var pad: float = beam_radius + 18.0
	if beam_phase == "cooldown":
		beam_timer -= dt
		if beam_timer <= 0.0:
			var target: PlayerActor = _pick_target_player(players)
			beam_phase = "telegraph"
			beam_timer = 0.90
			beam_phase_dur = 0.90
			var base: Vector2 = target.global_position if target != null else GameConfig.ARENA_CENTER
			var off: Vector2 = Vector2.from_angle(randf() * TAU) * randf_range(72.0, 118.0)
			beam_pos = Vector2(clampf(base.x + off.x, GameConfig.ARENA_LEFT + pad, GameConfig.ARENA_RIGHT - pad), clampf(base.y + off.y, GameConfig.ARENA_TOP + pad, GameConfig.ARENA_BOTTOM - pad))
			AudioManager.play_sfx("laser_charge")
	elif beam_phase == "telegraph":
		beam_timer -= dt
		var prog: float = clampf(1.0 - beam_timer / maxf(0.01, beam_phase_dur), 0.0, 1.0)
		if prog < 0.55:
			var target: PlayerActor = _pick_target_player(players, beam_pos)
			if target != null:
				beam_pos += (target.global_position - beam_pos).normalized() * (beam_track_speed * 0.42 * dt)
		if beam_timer <= 0.0:
			beam_phase = "active"
			beam_timer = 3.50
			beam_phase_dur = 3.50
			beam_damage_timer = 0.04
			beam_scorch_timer = 0.0
			beam_sfx_timer = 0.0
			scorch_points.clear()
			AudioManager.play_sfx("laser_tick")
	elif beam_phase == "active":
		beam_timer -= dt
		var target: PlayerActor = _pick_target_player(players, beam_pos)
		if target != null:
			var to_t: Vector2 = target.global_position - beam_pos
			if to_t.length() > 3.0:
				beam_pos += to_t.normalized() * minf(to_t.length(), beam_track_speed * dt)
		beam_pos = Vector2(clampf(beam_pos.x, GameConfig.ARENA_LEFT + pad, GameConfig.ARENA_RIGHT - pad), clampf(beam_pos.y, GameConfig.ARENA_TOP + pad, GameConfig.ARENA_BOTTOM - pad))

		beam_scorch_timer -= dt
		if beam_scorch_timer <= 0.0:
			beam_scorch_timer = 0.048
			scorch_points.append({"pos": beam_pos, "life": 1.2, "max_life": 1.2})
			if scorch_points.size() > 36:
				scorch_points.pop_front()
			beam_spark_requested.emit(beam_pos)

		beam_sfx_timer -= dt
		if beam_sfx_timer <= 0.0:
			beam_sfx_timer = 0.19
			AudioManager.play_sfx("laser_tick", -5.0)

		beam_damage_timer -= dt
		if beam_damage_timer <= 0.0:
			beam_damage_timer = 0.33
			beam_tick_hit.emit(beam_pos, beam_radius, beam_tick_damage)

		if beam_timer <= 0.0:
			beam_phase = "cooldown"
			beam_timer = maxf(4.6, 6.2 - float(maxi(0, _wave_number - 4)) * 0.25) * tempo
			beam_phase_dur = beam_timer


func _draw() -> void:
	# 1. Sequential Burrower Dirt Clods & Rock Fissure Cracks (ZERO thin spaghetti lines!)
	for f in burrow_fissures:
		var ratio: float = clampf(float(f["life"]) / maxf(0.01, float(f["max_life"])), 0.0, 1.0)
		if ratio < 0.04:
			continue
		var pos: Vector2 = f["pos"]
		var rx: float = float(f["rx"]) * (0.65 + 0.35 * ratio)
		var ry: float = float(f["ry"]) * (0.65 + 0.35 * ratio)
		var ang: float = float(f["angle"])
		var dir: Vector2 = Vector2(cos(ang), sin(ang))
		var perp: Vector2 = Vector2(-dir.y, dir.x)

		# Small jagged rocky crack on the cave floor underneath the clod
		var crack_pts: PackedVector2Array = PackedVector2Array([
			pos - dir * (rx * 1.15) + perp * 2.5,
			pos - dir * (rx * 0.2) - perp * 3.0,
			pos + dir * (rx * 0.95) + perp * 1.8,
		])
		draw_polyline(crack_pts, Color(0.043, 0.039, 0.047, 0.72 * ratio), 3.0, true)

		# Chunky jagged earthen dirt clod with matte highlight & dark outline
		var clod: PackedVector2Array = PackedVector2Array([
			pos + Vector2(-rx, ry * 0.35),
			pos + Vector2(-rx * 0.65, -ry * 0.75),
			pos + Vector2(-rx * 0.08, -ry * 0.38),
			pos + Vector2(rx * 0.26, -ry * 0.92),
			pos + Vector2(rx * 0.78, -ry * 0.42),
			pos + Vector2(rx, ry * 0.38),
			pos + Vector2(rx * 0.25, ry * 0.65),
			pos + Vector2(-rx * 0.40, ry * 0.62),
		])
		draw_colored_polygon(clod, Color(0.36, 0.25, 0.17, 0.92 * ratio))
		var hi_clod: PackedVector2Array = PackedVector2Array([
			pos + Vector2(-rx * 0.45, -ry * 0.12),
			pos + Vector2(rx * 0.18, -ry * 0.68),
			pos + Vector2(rx * 0.48, -ry * 0.05),
		])
		draw_colored_polygon(hi_clod, Color(0.55, 0.40, 0.28, 0.85 * ratio))
		var c_clod: PackedVector2Array = clod.duplicate()
		c_clod.append(clod[0])
		draw_polyline(c_clod, Color(0.043, 0.039, 0.047, 0.88 * ratio), 2.4, true)

	# 2. Continuous laser ground scorch trail
	if scorch_points.size() >= 2:
		for i in range(1, scorch_points.size()):
			var a: Dictionary = scorch_points[i - 1]
			var b: Dictionary = scorch_points[i]
			var ratio: float = clampf(float(b["life"]) / float(b["max_life"]), 0.0, 1.0)
			draw_line(a["pos"], b["pos"], Color(0.11, 0.07, 0.08, 0.65 * ratio), 22.0 * ratio, true)
			if ratio > 0.18:
				draw_line(a["pos"], b["pos"], Color(0.92, 0.40, 0.16, 0.72 * ratio), 9.0 * ratio, true)

	# 3. Sky Meteors: growing ground shadow, warning ring, & falling boulder/fireball
	for m in meteors:
		var p: float = clampf(float(m["elapsed"]) / maxf(0.01, float(m["duration"])), 0.0, 1.0)
		var pos: Vector2 = m["pos"]
		var rad: float = float(m["radius"])
		var is_fire: bool = bool(m["is_fire"])
		var ring_col: Color = GameConfig.COL_EMBER if is_fire else GameConfig.COL_SPAWN_RED

		draw_circle(pos, rad * (0.25 + p * 0.75), Color(0.043, 0.039, 0.047, 0.22 + p * 0.26))
		draw_arc(pos, rad, 0.0, TAU, 28, GameConfig.COL_OUTLINE, 5.2, true)
		draw_arc(pos, rad, 0.0, TAU, 28, ring_col, 2.8, true)
		draw_arc(pos, rad * p, 0.0, TAU, 24, Color(ring_col.r, ring_col.g, ring_col.b, 0.75), 2.4, true)

		if p > 0.45:
			var fall_t: float = clampf((p - 0.45) / 0.55, 0.0, 1.0)
			var ease_fall: float = fall_t * fall_t
			var sky_pos: Vector2 = pos + Vector2(0.0, lerpf(-540.0, 0.0, ease_fall))
			if is_fire:
				draw_line(sky_pos + Vector2(0.0, -56.0), sky_pos, Color(0.95, 0.42, 0.14, 0.55), 18.0, true)
				draw_circle(sky_pos, 22.0, GameConfig.COL_OUTLINE)
				draw_circle(sky_pos, 17.5, GameConfig.COL_EMBER)
				draw_circle(sky_pos + Vector2(0.0, 3.0), 10.5, GameConfig.COL_EMBER_BRIGHT)
			else:
				var rock_r: float = 21.0
				var poly: PackedVector2Array = PackedVector2Array([
					sky_pos + Vector2(-rock_r, -4.0), sky_pos + Vector2(-10.0, -rock_r),
					sky_pos + Vector2(12.0, -17.0), sky_pos + Vector2(rock_r, 2.0),
					sky_pos + Vector2(8.0, rock_r), sky_pos + Vector2(-14.0, 16.0),
				])
				draw_colored_polygon(poly, Color("#574e52"))
				var cp: PackedVector2Array = poly.duplicate()
				cp.append(poly[0])
				draw_polyline(cp, GameConfig.COL_OUTLINE, 3.8, true)

	# 4. 3-Layer Tracking Ceiling Laser Beam (Clear telegraph + Matte Halo + Energy Band + Live Core)
	var sky_top: Vector2 = Vector2(beam_pos.x, beam_pos.y - 780.0)
	if beam_phase == "telegraph":
		var prog: float = clampf(1.0 - beam_timer / maxf(0.01, beam_phase_dur), 0.0, 1.0)
		draw_dashed_line(sky_top, beam_pos, Color(0.043, 0.039, 0.047, 0.65), 7.5, 16.0)
		draw_dashed_line(sky_top, beam_pos, Color(0.95, 0.34, 0.28, 0.55 + prog * 0.42), 3.6, 16.0)
		var ret_r: float = beam_radius * (1.35 - prog * 0.35)
		draw_arc(beam_pos, ret_r, 0.0, TAU, 24, GameConfig.COL_OUTLINE, 5.4, true)
		draw_arc(beam_pos, ret_r, 0.0, TAU, 24, GameConfig.COL_LASER_OUTER, 2.8, true)
		draw_circle(beam_pos, 4.0 + prog * 5.0, GameConfig.COL_LASER_CORE)
	elif beam_phase == "active":
		var t_sec: float = float(Time.get_ticks_msec()) * 0.001
		var pulse: float = 1.0 + sin(t_sec * 36.0) * 0.10
		# Layer 1: Soft matte outer crimson-amber energy halo
		draw_line(sky_top, beam_pos, Color(0.88, 0.26, 0.20, 0.34), beam_radius * 2.55 * pulse, true)
		draw_line(sky_top, beam_pos, Color(0.92, 0.38, 0.18, 0.72), beam_radius * 1.48 * pulse, true)
		# Layer 2: Bright undulating molten inner band
		var wave_pts: PackedVector2Array = PackedVector2Array()
		var segs: int = 16
		for s in range(segs + 1):
			var frac: float = float(s) / float(segs)
			var y_pt: float = lerpf(sky_top.y, beam_pos.y, frac)
			var wobble_x: float = sin(frac * 14.0 - t_sec * 28.0) * 3.8 * (1.0 - frac * 0.5)
			wave_pts.append(Vector2(beam_pos.x + wobble_x, y_pt))
		draw_polyline(wave_pts, Color(1.0, 0.68, 0.28, 0.88), beam_radius * 0.88 * pulse, true)
		# Layer 3: Crisp luminous pale-gold core
		draw_polyline(wave_pts, GameConfig.COL_LASER_CORE, beam_radius * 0.38 * pulse, true)

		# Ground impact flare rings
		draw_circle(beam_pos, beam_radius * 1.38 * pulse, Color(0.90, 0.30, 0.20, 0.36))
		draw_arc(beam_pos, beam_radius * 1.05 * pulse, 0.0, TAU, 24, GameConfig.COL_OUTLINE, 4.6, true)
		draw_circle(beam_pos, beam_radius * 0.92 * pulse, Color(1.0, 0.56, 0.22, 0.86))
		draw_circle(beam_pos, beam_radius * 0.48 * pulse, GameConfig.COL_LASER_CORE)
