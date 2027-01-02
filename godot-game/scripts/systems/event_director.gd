class_name EventDirector
extends Node2D

signal event_started(event_kind: String)
signal golden_swarm_spawn_requested(positions: Array)
signal altar_completed(player: PlayerActor, pos: Vector2)
signal crystal_broken(pos: Vector2, shards: int, xp: int)
signal darkness_toggled(active: bool)

const EVENT_KINDS: Array[String] = ["golden_swarm", "darkness", "sacrifice_altar", "crystal_rain"]

var active_event: String = ""
var event_triggered_this_wave: bool = false
var trigger_at_remaining: float = 18.0

# Darkness wave CanvasModulate (real Godot lighting!)
var _dark_modulate: CanvasModulate
var _dark_tween: Tween = null
var darkness_active: bool = false

# Sacrifice Altar state
var altar_active: bool = false
var altar_used: bool = false
var altar_pos: Vector2 = GameConfig.ARENA_CENTER
var altar_radius: float = 54.0
var altar_progress: float = 0.0
var altar_hold_time: float = 1.5

# Destructible Crystal Rain nodes
var crystals: Array[Dictionary] = [] # {pos, hp, max_hp, radius, color, hit_flash}
var _last_event_kind: String = ""
var _pulse_t: float = 0.0


func _ready() -> void:
	z_index = 5
	_dark_modulate = CanvasModulate.new()
	_dark_modulate.color = Color.WHITE
	add_child(_dark_modulate)


func configure_for_wave(wave_number: int, wave_duration: float) -> void:
	clear_wave_event()
	if wave_number >= 2:
		event_triggered_this_wave = false
		trigger_at_remaining = randf_range(wave_duration * 0.48, wave_duration * 0.72)
	else:
		event_triggered_this_wave = true


func clear_wave_event() -> void:
	active_event = ""
	altar_active = false
	altar_used = false
	altar_progress = 0.0
	crystals.clear()
	_set_darkness(false)
	queue_redraw()


func _set_darkness(enabled: bool) -> void:
	if darkness_active == enabled and _dark_modulate.color == (Color(0.16, 0.14, 0.22, 1.0) if enabled else Color.WHITE):
		return
	darkness_active = enabled
	darkness_toggled.emit(enabled)
	if _dark_tween != null and _dark_tween.is_valid():
		_dark_tween.kill()
	_dark_tween = create_tween()
	var target: Color = Color(0.16, 0.14, 0.22, 1.0) if enabled else Color.WHITE
	_dark_tween.tween_property(_dark_modulate, "color", target, 0.65).set_trans(Tween.TRANS_SINE)


func step_events(dt: float, wave_time_remaining: float, players: Array, arena: ArenaManager) -> void:
	_pulse_t += dt

	if not event_triggered_this_wave and wave_time_remaining <= trigger_at_remaining:
		event_triggered_this_wave = true
		_trigger_random_event(arena)

	# Sacrifice Altar interaction (hold inside ring for 1.5s -> sacrifice 20% current HP for big Shards + Fury buff!)
	if altar_active and not altar_used:
		var occupant: PlayerActor = null
		for p in players:
			if is_instance_valid(p) and p.is_alive() and not p.is_clone:
				if p.global_position.distance_squared_to(altar_pos) <= altar_radius * altar_radius:
					occupant = p
					break
		if occupant != null:
			altar_progress = minf(1.0, altar_progress + dt / altar_hold_time)
			if altar_progress >= 1.0:
				altar_used = true
				altar_active = false
				var cost_hp: int = maxi(5, roundi(float(occupant.hp) * 0.20))
				occupant.hp = maxi(1, occupant.hp - cost_hp)
				occupant.shards += 85
				occupant.fury_buff_timer = 12.0
				occupant.trigger_squash(Vector2(0.80, 1.30), 0.25)
				altar_completed.emit(occupant, altar_pos)
		else:
			altar_progress = maxf(0.0, altar_progress - dt * 0.9)

	# Decay crystal hit flash
	for cr in crystals:
		if float(cr["hit_flash"]) > 0.0:
			cr["hit_flash"] = maxf(0.0, float(cr["hit_flash"]) - dt)

	if altar_active or not crystals.is_empty():
		queue_redraw()


func _trigger_random_event(arena: ArenaManager) -> void:
	var pool: Array[String] = []
	for k in EVENT_KINDS:
		if k != _last_event_kind:
			pool.append(k)
	var chosen: String = pool[randi() % pool.size()]
	_last_event_kind = chosen
	active_event = chosen
	event_started.emit(chosen)

	if chosen == "golden_swarm":
		var pts: Array[Vector2] = []
		for _i in range(5):
			var raw: Vector2 = Vector2(randf_range(GameConfig.ARENA_LEFT + 90.0, GameConfig.ARENA_RIGHT - 90.0), randf_range(GameConfig.ARENA_TOP + 90.0, GameConfig.ARENA_BOTTOM - 90.0))
			var safe: Vector2 = arena.get_safe_spawn_point(raw, 18.0, GameConfig.SAFE_SPAWN_CLEARANCE) if arena != null else raw
			pts.append(safe)
		golden_swarm_spawn_requested.emit(pts)
	elif chosen == "darkness":
		_set_darkness(true)
	elif chosen == "sacrifice_altar":
		altar_pos = arena.get_safe_spawn_point(GameConfig.ARENA_CENTER + Vector2(randf_range(-240.0, 240.0), randf_range(-160.0, 160.0)), 42.0, GameConfig.SAFE_SPAWN_CLEARANCE) if arena != null else GameConfig.ARENA_CENTER
		altar_active = true
		altar_used = false
		altar_progress = 0.0
	elif chosen == "crystal_rain":
		crystals.clear()
		var min_spacing: float = 120.0
		for _i in range(6):
			var chosen_pos: Vector2 = Vector2.INF
			for _attempt in range(32):
				var raw: Vector2 = Vector2(
					randf_range(GameConfig.ARENA_LEFT + 110.0, GameConfig.ARENA_RIGHT - 110.0),
					randf_range(GameConfig.ARENA_TOP + 110.0, GameConfig.ARENA_BOTTOM - 110.0)
				)
				var safe: Vector2 = arena.get_safe_spawn_point(raw, 28.0, GameConfig.SAFE_SPAWN_CLEARANCE) if arena != null else raw
				var overlaps: bool = false
				for existing in crystals:
					if safe.distance_squared_to(existing["pos"]) < min_spacing * min_spacing:
						overlaps = true
						break
				if not overlaps:
					chosen_pos = safe
					break
			if chosen_pos == Vector2.INF:
				continue
			var is_amber: bool = (crystals.size() % 2 == 0)
			crystals.append({
				"pos": chosen_pos,
				"hp": 36,
				"max_hp": 36,
				"radius": 24.0,
				"hit_flash": 0.0,
				"color": Color("#c98a32") if is_amber else Color("#8f4b6d"),
				"hi_color": Color("#eab95e") if is_amber else Color("#ba7297"),
				"shade_color": Color("#7d4f18") if is_amber else Color("#52263c"),
			})
	queue_redraw()


func damage_crystals_in_radius(center: Vector2, rad: float, dmg: int) -> void:
	for i in range(crystals.size() - 1, -1, -1):
		var cr: Dictionary = crystals[i]
		var reach: float = rad + float(cr["radius"])
		if center.distance_squared_to(cr["pos"]) <= reach * reach:
			cr["hp"] = int(cr["hp"]) - maxi(8, dmg)
			cr["hit_flash"] = GameConfig.HIT_FLASH_DURATION
			if int(cr["hp"]) <= 0:
				var p: Vector2 = cr["pos"]
				crystals.remove_at(i)
				crystal_broken.emit(p, 16, 20)
	queue_redraw()


func _draw() -> void:
	# 1. Fungal Sacrifice Altar
	if altar_active and not altar_used:
		var pulse: float = 1.0 + sin(_pulse_t * 4.0) * 0.05
		draw_circle(altar_pos, altar_radius * pulse, Color(0.71, 0.20, 0.28, 0.16))
		draw_arc(altar_pos, altar_radius, 0.0, TAU, 36, GameConfig.COL_OUTLINE, 6.2, true)
		draw_arc(altar_pos, altar_radius, 0.0, TAU, 36, GameConfig.COL_FUNGAL_CRIMSON_HI, 3.0, true)
		if altar_progress > 0.01:
			draw_arc(altar_pos, altar_radius - 5.0, -PI * 0.5, -PI * 0.5 + TAU * altar_progress, 36, GameConfig.COL_AMBER_BRIGHT, 6.5, true)

		var ped: PackedVector2Array = PackedVector2Array([
			altar_pos + Vector2(-22.0, 14.0), altar_pos + Vector2(-17.0, -14.0),
			altar_pos + Vector2(17.0, -14.0), altar_pos + Vector2(22.0, 14.0),
		])
		draw_colored_polygon(ped, Color("#3a3240"))
		var cped: PackedVector2Array = ped.duplicate()
		cped.append(ped[0])
		draw_polyline(cped, GameConfig.COL_OUTLINE, 3.6, true)
		draw_circle(altar_pos + Vector2(0.0, -12.0), 10.0, GameConfig.COL_OUTLINE)
		draw_circle(altar_pos + Vector2(0.0, -12.0), 7.0, GameConfig.COL_FUNGAL_CRIMSON_HI)

	# 2. Destructible Matte Amber / Fungal Cave Crystal Clusters (thick black outlines, zero overlap!)
	for cr in crystals:
		var pos: Vector2 = cr["pos"]
		var r: float = float(cr["radius"])
		var flash_mix: float = 0.48 * clampf(float(cr["hit_flash"]) / maxf(0.001, GameConfig.HIT_FLASH_DURATION), 0.0, 1.0)
		var base_c: Color = (cr["color"] as Color).lerp(Color.WHITE, flash_mix)
		var hi_c: Color = (cr.get("hi_color", GameConfig.COL_AMBER_BRIGHT) as Color).lerp(Color.WHITE, flash_mix)
		var sh_c: Color = (cr.get("shade_color", Color("#6b4214")) as Color).lerp(Color.WHITE, flash_mix)

		# Ground shadow & rocky crystal base nest
		draw_circle(pos + Vector2(0.0, r * 0.56), r * 0.88, Color(0.043, 0.039, 0.047, 0.38))

		# Left angled side shard
		var left_sh: PackedVector2Array = PackedVector2Array([
			pos + Vector2(-r * 0.82, r * 0.48),
			pos + Vector2(-r * 0.96, -r * 0.28),
			pos + Vector2(-r * 0.42, -r * 0.52),
			pos + Vector2(-r * 0.16, r * 0.48),
		])
		draw_colored_polygon(left_sh, sh_c)
		var cl: PackedVector2Array = left_sh.duplicate()
		cl.append(left_sh[0])
		draw_polyline(cl, GameConfig.COL_OUTLINE, 3.0, true)

		# Right angled side shard
		var right_sh: PackedVector2Array = PackedVector2Array([
			pos + Vector2(r * 0.16, r * 0.48),
			pos + Vector2(r * 0.52, -r * 0.44),
			pos + Vector2(r * 0.96, -r * 0.16),
			pos + Vector2(r * 0.78, r * 0.50),
		])
		draw_colored_polygon(right_sh, base_c)
		var cr_p: PackedVector2Array = right_sh.duplicate()
		cr_p.append(right_sh[0])
		draw_polyline(cr_p, GameConfig.COL_OUTLINE, 3.0, true)

		# Main tall central crystal spire with flat 2-tone cel facet
		var main_sh: PackedVector2Array = PackedVector2Array([
			pos + Vector2(0.0, -r * 1.26),
			pos + Vector2(r * 0.52, -r * 0.32),
			pos + Vector2(r * 0.40, r * 0.62),
			pos + Vector2(-r * 0.40, r * 0.62),
			pos + Vector2(-r * 0.52, -r * 0.32),
		])
		draw_colored_polygon(main_sh, base_c)
		var facet_hi: PackedVector2Array = PackedVector2Array([
			pos + Vector2(0.0, -r * 1.15),
			pos + Vector2(-r * 0.04, r * 0.52),
			pos + Vector2(-r * 0.36, r * 0.52),
			pos + Vector2(-r * 0.44, -r * 0.28),
		])
		draw_colored_polygon(facet_hi, hi_c)
		var cm: PackedVector2Array = main_sh.duplicate()
		cm.append(main_sh[0])
		draw_polyline(cm, GameConfig.COL_OUTLINE, 3.4, true)
