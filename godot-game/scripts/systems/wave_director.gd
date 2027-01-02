class_name WaveDirector
extends Node2D

signal enemy_spawn_requested(archetype: String, pos: Vector2, hp_mult: float, speed_mult: float, elite_kind: String, is_golden: bool)
signal wave_completed(wave_number: int)

var current_wave: int = 1
var wave_def: Dictionary = {}
var time_remaining: float = 28.0
var wave_duration: float = 28.0
var is_coop: bool = false
var danger_level: int = 1
var cursed_speed_mult: float = 1.0
var cursed_density_mult: float = 1.0

var pending_burrows: Array[Dictionary] = []
var _beat_index: int = 0
var _breather_timer: float = 0.55


func start_wave(wave_number: int, p_is_coop: bool, p_danger: int, p_cursed_speed: float = 1.0, p_cursed_density: float = 1.0) -> Dictionary:
	current_wave = wave_number
	is_coop = p_is_coop
	danger_level = p_danger
	cursed_speed_mult = p_cursed_speed
	cursed_density_mult = p_cursed_density
	wave_def = GameData.get_wave_definition(wave_number)
	wave_duration = float(wave_def["duration"])
	time_remaining = wave_duration
	pending_burrows.clear()
	_beat_index = 0
	_breather_timer = 0.38 if is_coop else 0.52
	queue_redraw()
	return wave_def


func clear_all() -> void:
	pending_burrows.clear()
	queue_redraw()


func step_wave(dt: float, players: Array, live_enemies: Array, arena: ArenaManager) -> void:
	time_remaining = maxf(0.0, time_remaining - dt)
	if time_remaining <= 0.0:
		pending_burrows.clear()
		queue_redraw()
		wave_completed.emit(current_wave)
		return

	var focus_pos: Vector2 = GameConfig.ARENA_CENTER
	var alive_players: Array = []
	for p in players:
		if is_instance_valid(p) and p.is_alive() and not p.is_clone:
			alive_players.append(p)
	if not alive_players.is_empty():
		var picked: PlayerActor = alive_players[randi() % alive_players.size()]
		focus_pos = picked.global_position

	var is_challenge: bool = bool(wave_def.get("is_challenge", false))
	var danger_cfg: Dictionary = GameConfig.get_danger_config(danger_level)

	# 1. Tick pulsing red X spawn markers -> emerge enemies strictly outside >= 65px danger clearance!
	for i in range(pending_burrows.size() - 1, -1, -1):
		var b: Dictionary = pending_burrows[i]
		b["elapsed"] = float(b["elapsed"]) + dt
		if float(b["elapsed"]) >= float(b["duration"]):
			var arch: String = str(b["archetype"])
			var pos: Vector2 = b["pos"]
			var r: float = float(GameData.ENEMIES[arch]["radius"])
			if arena != null and arena.is_point_unsafe_for_spawn(pos, GameConfig.SAFE_SPAWN_CLEARANCE):
				pos = arena.get_safe_spawn_point(pos, r, GameConfig.SAFE_SPAWN_CLEARANCE)

			var elite_kind: String = _roll_elite_kind(arch, is_challenge, float(danger_cfg["elite_bonus"]), live_enemies)
			enemy_spawn_requested.emit(arch, pos, float(b["hp_mult"]), float(b["speed_mult"]), elite_kind, false)
			pending_burrows.remove_at(i)

	if time_remaining <= 1.4:
		queue_redraw()
		return

	if live_enemies.is_empty() and pending_burrows.is_empty() and _breather_timer > 0.72:
		_breather_timer = 0.72

	_breather_timer -= dt
	if _breather_timer <= 0.0:
		var beats: Array = wave_def["beats"]
		var beat: Dictionary = beats[_beat_index % beats.size()]
		_beat_index += 1
		var spawned_cnt: int = _dispatch_beat(beat, focus_pos, live_enemies, arena, danger_cfg)
		var raw_br: float = clampf(float(beat["breather"]), 1.6, 3.6)
		var br: float = maxf(1.0, raw_br / 1.38) if is_coop else raw_br
		_breather_timer = (GameConfig.BURROW_TELEGRAPH_DURATION + br) if spawned_cnt > 0 else (0.9 if is_coop else 1.2)

	queue_redraw()


func _roll_elite_kind(arch: String, is_challenge: bool, danger_elite_bonus: float, live_enemies: Array) -> String:
	if current_wave < 3 or arch == "drone" or arch == "burrower":
		return ""
	var active_elites: int = 0
	for e in live_enemies:
		if is_instance_valid(e) and e.alive and e.elite_kind != "":
			active_elites += 1
	var base_max: int = (4 if current_wave >= 10 else 3) if is_challenge else (2 if current_wave >= 6 else 1)
	var max_elites: int = base_max + (1 if is_coop else 0)
	var chance: float = (0.64 if is_challenge else 0.34) + danger_elite_bonus
	if active_elites < max_elites and randf() < chance:
		var roll: float = randf()
		if arch == "charger" or roll < 0.38:
			return "shielded"
		elif roll < 0.70:
			return "splitter"
		else:
			return "sniper"
	return ""


func _dispatch_beat(beat: Dictionary, player_pos: Vector2, live_enemies: Array, arena: ArenaManager, danger_cfg: Dictionary) -> int:
	var counts: Dictionary = _count_active(live_enemies)
	var base_caps: Dictionary = wave_def["caps"]
	var d_mult: float = (GameConfig.COOP_DENSITY_MULT if is_coop else 1.0) * float(danger_cfg["density_mult"]) * cursed_density_mult

	var max_total: int = mini(42, roundi(float(base_caps["total"]) * d_mult))
	var requested: Array[String] = []
	for u in beat["units"]:
		var arch: String = str(u["id"])
		var cnt: int = maxi(1, roundi(float(u["count"]) * d_mult))
		for _k in range(cnt):
			if int(counts["total"]) >= max_total:
				break
			if arch != "swarmer":
				var cap_k: int = roundi(float(base_caps.get(arch, 0)) * d_mult)
				if int(counts.get(arch, 0)) >= cap_k:
					continue
			requested.append(arch)
			counts["total"] = int(counts["total"]) + 1
			counts[arch] = int(counts.get(arch, 0)) + 1

	if requested.is_empty():
		return 0

	var hp_m: float = float(wave_def["hp_mult"]) * float(danger_cfg["hp_mult"]) * (GameConfig.COOP_ENEMY_HP_MULT if is_coop else 1.0)
	var spd_m: float = float(wave_def["speed_mult"]) * float(danger_cfg["speed_mult"]) * cursed_speed_mult

	var base_angle: float = randf() * TAU
	var placed: int = 0
	var placed_pts: Array[Vector2] = []
	var pattern: String = str(beat["pattern"])

	for idx in range(requested.size()):
		var arch: String = requested[idx]
		var is_ranged: bool = (arch == "spitter" or arch == "flyer")
		var ang: float = base_angle
		if pattern == "encircle_ring":
			ang = base_angle + (float(idx) / float(requested.size())) * TAU + randf_range(-0.14, 0.14)
		elif pattern == "flank_pincer":
			var half: int = int(ceilf(float(requested.size()) * 0.5))
			var side: float = 0.0 if idx < half else PI
			ang = base_angle + side + randf_range(-0.4, 0.4)
		else:
			ang = base_angle + (float(idx) / maxf(1.0, float(requested.size() - 1)) - 0.5) * 1.35

		var dist_r: float = randf_range(310.0, 395.0) if is_ranged else randf_range(225.0, 315.0)
		var raw_pos: Vector2 = player_pos + Vector2(cos(ang), sin(ang)) * dist_r
		var safe_pos: Vector2 = _pick_validated_spawn(raw_pos, player_pos, arch, placed_pts, arena)
		if safe_pos != Vector2.INF:
			placed_pts.append(safe_pos)
			pending_burrows.append({
				"archetype": arch,
				"pos": safe_pos,
				"elapsed": 0.0,
				"duration": GameConfig.BURROW_TELEGRAPH_DURATION,
				"hp_mult": hp_m,
				"speed_mult": spd_m,
			})
			placed += 1
	return placed


func _pick_validated_spawn(raw: Vector2, player_pos: Vector2, arch: String, existing: Array[Vector2], arena: ArenaManager) -> Vector2:
	var r: float = float(GameData.ENEMIES[arch]["radius"])
	var clearance: float = maxf(GameConfig.SAFE_SPAWN_CLEARANCE, 65.0 + r * 0.3)
	var min_p_dist: float = 215.0 if (arch == "spitter" or arch == "flyer" or arch == "drone") else 175.0
	var pad: float = r + 32.0
	var min_x: float = GameConfig.ARENA_LEFT + pad
	var max_x: float = GameConfig.ARENA_RIGHT - pad
	var min_y: float = GameConfig.ARENA_TOP + pad
	var max_y: float = GameConfig.ARENA_BOTTOM - pad

	var cand: Vector2 = Vector2(clampf(raw.x, min_x, max_x), clampf(raw.y, min_y, max_y))
	if _is_clean_spot(cand, player_pos, min_p_dist, clearance, existing, arena):
		return cand

	for attempt in range(22):
		if attempt < 8:
			var a: float = randf() * TAU
			var rad: float = 75.0 + float(attempt) * 28.0
			cand = Vector2(clampf(raw.x + cos(a) * rad, min_x, max_x), clampf(raw.y + sin(a) * rad, min_y, max_y))
		else:
			cand = Vector2(randf_range(min_x, max_x), randf_range(min_y, max_y))
		if _is_clean_spot(cand, player_pos, min_p_dist, clearance, existing, arena, attempt < 16):
			return cand

	if arena != null:
		var fb: Vector2 = arena.get_safe_spawn_point(GameConfig.ARENA_CENTER, r, clearance)
		if not arena.is_point_unsafe_for_spawn(fb, clearance):
			return fb
	return Vector2.INF


func _is_clean_spot(pos: Vector2, player_pos: Vector2, min_p_dist: float, clearance: float, existing: Array[Vector2], arena: ArenaManager, check_spacing: bool = true) -> bool:
	if pos.distance_squared_to(player_pos) < min_p_dist * min_p_dist:
		return false
	if arena != null and arena.is_point_unsafe_for_spawn(pos, clearance):
		return false
	if check_spacing:
		for ex in existing:
			if pos.distance_squared_to(ex) < 56.0 * 56.0:
				return false
		for pb in pending_burrows:
			if pos.distance_squared_to(pb["pos"]) < 52.0 * 52.0:
				return false
	return true


func _count_active(live_enemies: Array) -> Dictionary:
	var c: Dictionary = {"total": 0, "charger": 0, "spitter": 0, "burrower": 0, "flyer": 0, "drone": 0}
	for e in live_enemies:
		if is_instance_valid(e) and e.alive:
			c["total"] = int(c["total"]) + 1
			c[e.archetype] = int(c.get(e.archetype, 0)) + 1
	for pb in pending_burrows:
		var a: String = str(pb["archetype"])
		c["total"] = int(c["total"]) + 1
		c[a] = int(c.get(a, 0)) + 1
	return c


func _draw() -> void:
	# Crisp pulsing red X spawn markers on floor
	for b in pending_burrows:
		var p: float = clampf(float(b["elapsed"]) / maxf(0.01, float(b["duration"])), 0.0, 1.0)
		var pos: Vector2 = b["pos"]
		var pulse: float = 1.0 + sin(p * PI * 4.0) * 0.16
		var sz: float = (12.0 + p * 5.0) * pulse
		draw_line(pos + Vector2(-sz, -sz), pos + Vector2(sz, sz), GameConfig.COL_OUTLINE, 8.2, true)
		draw_line(pos + Vector2(sz, -sz), pos + Vector2(-sz, sz), GameConfig.COL_OUTLINE, 8.2, true)
		draw_line(pos + Vector2(-sz, -sz), pos + Vector2(sz, sz), GameConfig.COL_SPAWN_RED, 4.2, true)
		draw_line(pos + Vector2(sz, -sz), pos + Vector2(-sz, sz), GameConfig.COL_SPAWN_RED, 4.2, true)
