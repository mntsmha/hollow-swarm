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
	burrow_fissures.append({"from": from_pt, "to": to_pt, "life": 2.4, "max_life": 2.4})
	if burrow_fissures.size() > 32:
		burrow_fissures.pop_front()


func step_hazards(dt: float, players: Array) -> void:
	# Decay scorch trail & burrow fissures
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
			AudioManager.play_sfx("laser_tick", -3.0)

		beam_damage_timer -= dt
		if beam_damage_timer <= 0.0:
			beam_damage_timer = 0.33
			beam_tick_hit.emit(beam_pos, beam_radius, beam_tick_damage)

		if beam_timer <= 0.0:
			beam_phase = "cooldown"
			beam_timer = maxf(4.6, 6.2 - float(maxi(0, _wave_number - 4)) * 0.25) * tempo
			beam_phase_dur = beam_timer


func _draw() -> void:
	# 1. Clean earthen burrower fissure tracks
	for f in burrow_fissures:
		var ratio: float = clampf(float(f["life"]) / float(f["max_life"]), 0.0, 1.0)
		draw_line(f["from"], f["to"], Color(0.23, 0.17, 0.14, 0.85 * ratio), 14.0, true)
		draw_line(f["from"], f["to"], Color(0.42, 0.31, 0.23, 0.80 * ratio), 7.5, true)

	# 2. Continuous laser ground scorch trail
	if scorch_points.size() >= 2:
		for i in range(1, scorch_points.size()):
			var a: Dictionary = scorch_points[i - 1]
			var b: Dictionary = scorch_points[i]
			var ratio: float = clampf(float(b["life"]) / float(b["max_life"]), 0.0, 1.0)
			draw_line(a["pos"], b["pos"], Color(0.12, 0.08, 0.08, 0.72 * ratio), 22.0 * ratio, true)
			draw_line(a["pos"], b["pos"], Color(1.0, 0.45, 0.14, 0.78 * ratio), 10.0 * ratio, true)

	# 3. Sky Meteors: growing ground shadow, dashed warning ring, & falling boulder/fireball from sky!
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

		# Visible descending sky projectile during final 48% of telegraph
		if p > 0.48:
			var fall_t: float = clampf((p - 0.48) / 0.52, 0.0, 1.0)
			var ease_fall: float = fall_t * fall_t
			var sky_pos: Vector2 = pos + Vector2(0.0, lerpf(-540.0, 0.0, ease_fall))
			if is_fire:
				draw_line(sky_pos + Vector2(0.0, -56.0), sky_pos, Color(0.95, 0.42, 0.14, 0.65), 18.0, true)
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

	# 4. 3-Layer Tracking Ceiling Laser Beam
	var sky_top: Vector2 = Vector2(beam_pos.x, beam_pos.y - 780.0)
	if beam_phase == "telegraph":
		var prog: float = clampf(1.0 - beam_timer / maxf(0.01, beam_phase_dur), 0.0, 1.0)
		draw_dashed_line(sky_top, beam_pos, Color(1.0, 0.35, 0.30, 0.45 + prog * 0.45), 4.0, 14.0)
		draw_arc(beam_pos, beam_radius * (1.25 - prog * 0.25), 0.0, TAU, 24, GameConfig.COL_LASER_OUTER, 3.5, true)
	elif beam_phase == "active":
		var pulse: float = 1.0 + sin(Time.get_ticks_msec() * 0.04) * 0.12
		# Layer 0: Crisp dark outline casing
		draw_line(sky_top, beam_pos, GameConfig.COL_OUTLINE, beam_radius * 2.15 * pulse, true)
		# Layer 1: Outer crimson plasma beam
		draw_line(sky_top, beam_pos, GameConfig.COL_LASER_OUTER, beam_radius * 1.75 * pulse, true)
		# Layer 2: Mid molten orange sheath
		draw_line(sky_top, beam_pos, GameConfig.COL_LASER_SCORCH, beam_radius * 1.15 * pulse, true)
		# Layer 3: Incandescent white-gold core
		draw_line(sky_top, beam_pos, GameConfig.COL_LASER_CORE, beam_radius * 0.56 * pulse, true)
		# Ground impact flare
		draw_circle(beam_pos, beam_radius * 1.25 * pulse, GameConfig.COL_OUTLINE)
		draw_circle(beam_pos, beam_radius * 1.05 * pulse, GameConfig.COL_LASER_OUTER)
		draw_circle(beam_pos, beam_radius * 0.65 * pulse, GameConfig.COL_LASER_CORE)
