class_name ArenaManager
extends Node2D

const LAYOUTS: Array[String] = ["open", "pillars", "cross", "pits"]

var current_layout: String = "open"
var current_biome: String = "fungal"
var round_seed: int = 1
var current_wave: int = 1

var rocks: Array[StaticRock] = []
var hazard_pools: Array[HazardPool] = []

var _walls_body: StaticBody2D
var _obstacles_root: Node2D
var _pools_root: Node2D
var _nav_region: NavigationRegion2D

# Deterministic static cavern floor details (pebbles, cracks, moss tufts, wall crags)
var _floor_pebbles: Array[Dictionary] = []
var _floor_cracks: Array[PackedVector2Array] = []
var _biome_cracks: Array[PackedVector2Array] = []
var _wall_bumps_top: PackedVector2Array = PackedVector2Array()
var _wall_bumps_bottom: PackedVector2Array = PackedVector2Array()
var _wall_bumps_left: PackedVector2Array = PackedVector2Array()
var _wall_bumps_right: PackedVector2Array = PackedVector2Array()


func _ready() -> void:
	z_index = -10
	_pools_root = Node2D.new()
	_pools_root.name = "HazardPools"
	_pools_root.z_index = -5
	add_child(_pools_root)

	_obstacles_root = Node2D.new()
	_obstacles_root.name = "StaticRocks"
	_obstacles_root.z_index = 0
	add_child(_obstacles_root)

	_nav_region = NavigationRegion2D.new()
	_nav_region.name = "ArenaNavigation"
	add_child(_nav_region)

	_build_outer_wall_physics()
	_generate_static_cavern_details()
	configure_for_wave(1, "open", "fungal")


func reset_run(seed_override: int = -1) -> void:
	round_seed = seed_override if seed_override >= 0 else randi_range(1, 9999)
	configure_for_wave(1, "open", "fungal")


func pick_layout_for_wave(wave_number: int) -> String:
	if wave_number <= 2:
		return "open"
	var pool: Array[String] = ["pillars", "cross", "pits"]
	var idx: int = absi(wave_number + round_seed * 13) % pool.size()
	return pool[idx]


func configure_for_wave(wave_number: int, forced_layout: String = "", forced_biome: String = "") -> void:
	current_wave = wave_number
	current_biome = forced_biome if forced_biome != "" else GameConfig.get_biome_for_wave(wave_number)
	current_layout = forced_layout if forced_layout != "" else pick_layout_for_wave(wave_number)
	_rebuild_layout_nodes()
	_bake_navigation_mesh()
	queue_redraw()


func set_darkness_mode(enabled: bool) -> void:
	for pool in hazard_pools:
		if is_instance_valid(pool):
			pool.set_darkness_light(enabled)


func _build_outer_wall_physics() -> void:
	_walls_body = StaticBody2D.new()
	_walls_body.name = "OuterCaveWalls"
	_walls_body.collision_layer = GameConfig.LAYER_WALLS
	_walls_body.collision_mask = 0
	add_child(_walls_body)

	var l: float = GameConfig.ARENA_LEFT
	var t: float = GameConfig.ARENA_TOP
	var r: float = GameConfig.ARENA_RIGHT
	var b: float = GameConfig.ARENA_BOTTOM
	var thick: float = 280.0

	var slabs: Array[PackedVector2Array] = [
		# Top slab
		PackedVector2Array([Vector2(l - thick, t - thick), Vector2(r + thick, t - thick), Vector2(r + thick, t), Vector2(l - thick, t)]),
		# Bottom slab
		PackedVector2Array([Vector2(l - thick, b), Vector2(r + thick, b), Vector2(r + thick, b + thick), Vector2(l - thick, b + thick)]),
		# Left slab
		PackedVector2Array([Vector2(l - thick, t), Vector2(l, t), Vector2(l, b), Vector2(l - thick, b)]),
		# Right slab
		PackedVector2Array([Vector2(r, t), Vector2(r + thick, t), Vector2(r + thick, b), Vector2(r, b)]),
	]

	for poly in slabs:
		var cp: CollisionPolygon2D = CollisionPolygon2D.new()
		cp.polygon = poly
		_walls_body.add_child(cp)


func _generate_static_cavern_details() -> void:
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = 42019

	_floor_pebbles.clear()
	for _i in range(85):
		_floor_pebbles.append({
			"pos": Vector2(
				rng.randf_range(GameConfig.ARENA_LEFT + 28.0, GameConfig.ARENA_RIGHT - 28.0),
				rng.randf_range(GameConfig.ARENA_TOP + 28.0, GameConfig.ARENA_BOTTOM - 28.0)
			),
			"rx": rng.randf_range(4.0, 11.0),
			"ry": rng.randf_range(3.0, 7.5),
			"light": rng.randf() > 0.48,
		})

	_floor_cracks.clear()
	for _j in range(18):
		var start: Vector2 = Vector2(
			rng.randf_range(GameConfig.ARENA_LEFT + 60.0, GameConfig.ARENA_RIGHT - 60.0),
			rng.randf_range(GameConfig.ARENA_TOP + 60.0, GameConfig.ARENA_BOTTOM - 60.0)
		)
		var ang: float = rng.randf() * TAU
		var mid: Vector2 = start + Vector2(cos(ang), sin(ang)) * rng.randf_range(26.0, 56.0)
		var end: Vector2 = mid + Vector2(cos(ang + rng.randf_range(-0.6, 0.6)), sin(ang + rng.randf_range(-0.6, 0.6))) * rng.randf_range(24.0, 48.0)
		_floor_cracks.append(PackedVector2Array([start, mid, end]))

	# Accent biome floor cracks (glowing magma in Ember, emerald venom in Venom)
	_biome_cracks.clear()
	var cx: float = GameConfig.ARENA_CENTER.x
	var cy: float = GameConfig.ARENA_CENTER.y
	for i in range(6):
		var a: float = (float(i) / 6.0) * TAU + 0.35
		var s: Vector2 = Vector2(cx + cos(a) * GameConfig.ARENA_PLAY_WIDTH * 0.22, cy + sin(a) * GameConfig.ARENA_PLAY_HEIGHT * 0.22)
		var m: Vector2 = s + Vector2(cos(a + 0.3) * 90.0, sin(a + 0.3) * 70.0)
		var e: Vector2 = m + Vector2(cos(a - 0.25) * 110.0, sin(a - 0.25) * 85.0)
		_biome_cracks.append(PackedVector2Array([s, m, e]))

	# Jagged cartoon cave wall lip profiles (purely decorative outside the exact physical box)
	_wall_bumps_top = _build_jagged_wall(Vector2(GameConfig.ARENA_LEFT - 40.0, GameConfig.ARENA_TOP), Vector2(GameConfig.ARENA_RIGHT + 40.0, GameConfig.ARENA_TOP), Vector2(0.0, -1.0), 36, rng)
	_wall_bumps_bottom = _build_jagged_wall(Vector2(GameConfig.ARENA_LEFT - 40.0, GameConfig.ARENA_BOTTOM), Vector2(GameConfig.ARENA_RIGHT + 40.0, GameConfig.ARENA_BOTTOM), Vector2(0.0, 1.0), 36, rng)
	_wall_bumps_left = _build_jagged_wall(Vector2(GameConfig.ARENA_LEFT, GameConfig.ARENA_TOP - 40.0), Vector2(GameConfig.ARENA_LEFT, GameConfig.ARENA_BOTTOM + 40.0), Vector2(-1.0, 0.0), 24, rng)
	_wall_bumps_right = _build_jagged_wall(Vector2(GameConfig.ARENA_RIGHT, GameConfig.ARENA_TOP - 40.0), Vector2(GameConfig.ARENA_RIGHT, GameConfig.ARENA_BOTTOM + 40.0), Vector2(1.0, 0.0), 24, rng)


func _build_jagged_wall(from_pt: Vector2, to_pt: Vector2, outward: Vector2, segs: int, rng: RandomNumberGenerator) -> PackedVector2Array:
	var pts: PackedVector2Array = PackedVector2Array()
	for i in range(segs + 1):
		var t: float = float(i) / float(segs)
		var base: Vector2 = from_pt.lerp(to_pt, t)
		var jag: float = rng.randf_range(0.0, 16.0)
		pts.append(base + outward * jag)
	return pts


func _rebuild_layout_nodes() -> void:
	for r in rocks:
		if is_instance_valid(r):
			r.queue_free()
	rocks.clear()
	for p in hazard_pools:
		if is_instance_valid(p):
			p.queue_free()
	hazard_pools.clear()

	var cx: float = GameConfig.ARENA_CENTER.x
	var cy: float = GameConfig.ARENA_CENTER.y
	var hw: float = GameConfig.ARENA_PLAY_WIDTH * 0.5
	var hh: float = GameConfig.ARENA_PLAY_HEIGHT * 0.5

	if current_layout == "pillars":
		var ox: float = maxf(195.0, hw * 0.44)
		var oy: float = maxf(150.0, hh * 0.42)
		var positions: Array[Vector2] = [
			Vector2(cx - ox, cy - oy),
			Vector2(cx + ox, cy - oy),
			Vector2(cx - ox, cy + oy),
			Vector2(cx + ox, cy + oy),
		]
		for i in range(positions.size()):
			var rock: StaticRock = StaticRock.new()
			_obstacles_root.add_child(rock)
			rock.configure(positions[i], 54.0, "pillar", current_biome, 91000 + i * 2657 + round_seed)
			rocks.append(rock)
	elif current_layout == "cross":
		var ox: float = hw * 0.68
		var oy: float = hh * 0.68
		var dx: float = (hw - ox) * 0.48 + 38.0
		var dy: float = (hh - oy) * 0.48 + 38.0
		var positions: Array[Vector2] = [
			Vector2(GameConfig.ARENA_LEFT + dx, GameConfig.ARENA_TOP + dy),
			Vector2(GameConfig.ARENA_RIGHT - dx, GameConfig.ARENA_TOP + dy),
			Vector2(GameConfig.ARENA_LEFT + dx, GameConfig.ARENA_BOTTOM - dy),
			Vector2(GameConfig.ARENA_RIGHT - dx, GameConfig.ARENA_BOTTOM - dy),
		]
		for i in range(positions.size()):
			var rock: StaticRock = StaticRock.new()
			_obstacles_root.add_child(rock)
			rock.configure(positions[i], 92.0, "corner", current_biome, 93000 + i * 3119 + round_seed)
			rocks.append(rock)
	elif current_layout == "pits":
		var ox: float = maxf(195.0, hw * 0.42)
		var kind: String = "venom" if current_biome == "venom" else "lava"
		var pool_specs: Array[Vector2] = [
			Vector2(cx - ox, cy - hh * 0.14),
			Vector2(cx + ox, cy + hh * 0.14),
		]
		for i in range(pool_specs.size()):
			var pool: HazardPool = HazardPool.new()
			_pools_root.add_child(pool)
			pool.configure(pool_specs[i], 96.0, 76.0, kind, current_biome, 71000 + i * 1337 + round_seed)
			hazard_pools.append(pool)


func _bake_navigation_mesh() -> void:
	var nav_poly: NavigationPolygon = NavigationPolygon.new()
	var source_geom: NavigationMeshSourceGeometryData2D = NavigationMeshSourceGeometryData2D.new()
	var margin: float = 20.0
	var min_x: float = GameConfig.ARENA_LEFT + margin
	var max_x: float = GameConfig.ARENA_RIGHT - margin
	var min_y: float = GameConfig.ARENA_TOP + margin
	var max_y: float = GameConfig.ARENA_BOTTOM - margin

	var outer: PackedVector2Array = PackedVector2Array([
		Vector2(min_x, min_y),
		Vector2(max_x, min_y),
		Vector2(max_x, max_y),
		Vector2(min_x, max_y),
	])
	source_geom.add_traversable_outline(outer)

	# Punch smart polygonal holes for static rocks & hazard pits so ground enemies route AROUND them!
	var hole_min_x: float = min_x + 12.0
	var hole_max_x: float = max_x - 12.0
	var hole_min_y: float = min_y + 12.0
	var hole_max_y: float = max_y - 12.0

	for rock in rocks:
		var hole: PackedVector2Array = PackedVector2Array()
		var segs: int = 10
		var pad_r: float = rock.radius + 26.0
		for s in range(segs):
			var a: float = (float(s) / float(segs)) * TAU
			var pt: Vector2 = rock.position + Vector2(cos(a) * pad_r, sin(a) * pad_r)
			pt.x = clampf(pt.x, hole_min_x, hole_max_x)
			pt.y = clampf(pt.y, hole_min_y, hole_max_y)
			hole.append(pt)
		source_geom.add_obstruction_outline(hole)

	for pool in hazard_pools:
		var hole: PackedVector2Array = PackedVector2Array()
		var segs: int = 12
		var pad_rx: float = pool.rx + 34.0
		var pad_ry: float = pool.ry + 34.0
		for s in range(segs):
			var a: float = (float(s) / float(segs)) * TAU
			var pt: Vector2 = pool.position + Vector2(cos(a) * pad_rx, sin(a) * pad_ry)
			pt.x = clampf(pt.x, hole_min_x, hole_max_x)
			pt.y = clampf(pt.y, hole_min_y, hole_max_y)
			hole.append(pt)
		source_geom.add_obstruction_outline(hole)

	nav_poly.agent_radius = 16.0
	NavigationServer2D.bake_from_source_geometry_data(nav_poly, source_geom)
	_nav_region.navigation_polygon = nav_poly


func get_navigation_next_point(from_pos: Vector2, to_pos: Vector2) -> Vector2:
	if _nav_region == null:
		return to_pos
	var map_rid: RID = _nav_region.get_navigation_map()
	if not map_rid.is_valid() or NavigationServer2D.map_get_iteration_id(map_rid) == 0:
		return to_pos
	var path: PackedVector2Array = NavigationServer2D.map_get_path(map_rid, from_pos, to_pos, true)
	if path.size() >= 2:
		if path[0].distance_squared_to(path[1]) < 64.0 and path.size() >= 3:
			return path[2]
		return path[1]
	return to_pos


func is_point_in_hazard_pool(world_pos: Vector2, pad: float = 0.0) -> HazardPool:
	for pool in hazard_pools:
		if is_instance_valid(pool) and pool.contains_point(world_pos, pad):
			return pool
	return null


func is_point_unsafe_for_spawn(world_pos: Vector2, clearance: float = GameConfig.SAFE_SPAWN_CLEARANCE) -> bool:
	if world_pos.x < GameConfig.ARENA_LEFT + 34.0 or world_pos.x > GameConfig.ARENA_RIGHT - 34.0:
		return true
	if world_pos.y < GameConfig.ARENA_TOP + 34.0 or world_pos.y > GameConfig.ARENA_BOTTOM - 34.0:
		return true
	for rock in rocks:
		if not is_instance_valid(rock):
			continue
		var min_d: float = rock.radius + clearance
		if world_pos.distance_squared_to(rock.position) < min_d * min_d:
			return true
	for pool in hazard_pools:
		if not is_instance_valid(pool):
			continue
		if pool.contains_point(world_pos, clearance):
			return true
	return false


func get_safe_spawn_point(desired: Vector2, entity_radius: float = 18.0, clearance: float = GameConfig.SAFE_SPAWN_CLEARANCE) -> Vector2:
	var pad: float = maxf(40.0, entity_radius + 26.0)
	var min_x: float = GameConfig.ARENA_LEFT + pad
	var max_x: float = GameConfig.ARENA_RIGHT - pad
	var min_y: float = GameConfig.ARENA_TOP + pad
	var max_y: float = GameConfig.ARENA_BOTTOM - pad

	var clamped: Vector2 = Vector2(clampf(desired.x, min_x, max_x), clampf(desired.y, min_y, max_y))
	if not is_point_unsafe_for_spawn(clamped, clearance):
		return clamped

	for _attempt in range(24):
		var cand: Vector2 = Vector2(randf_range(min_x, max_x), randf_range(min_y, max_y))
		if not is_point_unsafe_for_spawn(cand, clearance):
			return cand

	if not is_point_unsafe_for_spawn(GameConfig.ARENA_CENTER, clearance):
		return GameConfig.ARENA_CENTER
	return Vector2(GameConfig.ARENA_CENTER.x, GameConfig.ARENA_TOP + 140.0)


func compute_hazard_avoidance(pos: Vector2, entity_radius: float, goal: Vector2) -> Vector2:
	var steer: Vector2 = Vector2.ZERO
	var buffer: float = entity_radius + 58.0

	# Avoid lava/venom pools smoothly
	for pool in hazard_pools:
		if not is_instance_valid(pool):
			continue
		var rx_buf: float = pool.rx + buffer
		var ry_buf: float = pool.ry + buffer
		var d: Vector2 = pos - pool.position
		var norm_dist: float = Vector2(d.x / rx_buf, d.y / ry_buf).length()
		if norm_dist >= 1.0:
			continue
		var n: Vector2 = Vector2(d.x / maxf(1.0, rx_buf * rx_buf), d.y / maxf(1.0, ry_buf * ry_buf))
		n = n.normalized() if n.length_squared() > 0.00001 else Vector2.RIGHT
		var t1: Vector2 = Vector2(-n.y, n.x)
		var to_goal: Vector2 = goal - pos
		var tang: Vector2 = t1 if t1.dot(to_goal) >= 0.0 else -t1
		var urgency: float = clampf((1.0 - norm_dist) / 0.42, 0.25, 1.9)
		var inside_rim: bool = pool.contains_point(pos, entity_radius + 10.0)
		var push_w: float = 2.6 if inside_rim else 1.4 * urgency
		var slide_w: float = 0.7 if inside_rim else 1.25 * urgency
		steer += n * push_w + tang * slide_w

	# Extra tangential rock steering so enemies glide smoothly around static boulders
	for rock in rocks:
		if not is_instance_valid(rock):
			continue
		var avoid_r: float = rock.radius + entity_radius + 36.0
		var d: Vector2 = pos - rock.position
		var dist: float = d.length()
		if dist >= avoid_r or dist < 0.001:
			continue
		var n: Vector2 = d / dist
		var t1: Vector2 = Vector2(-n.y, n.x)
		var tang: Vector2 = t1 if t1.dot(goal - pos) >= 0.0 else -t1
		var urgency: float = clampf(1.0 - dist / avoid_r, 0.15, 1.2)
		steer += n * (1.1 * urgency) + tang * (1.35 * urgency)

	return steer


func clamp_to_arena(pos: Vector2, radius: float) -> Vector2:
	return Vector2(
		clampf(pos.x, GameConfig.ARENA_LEFT + radius, GameConfig.ARENA_RIGHT - radius),
		clampf(pos.y, GameConfig.ARENA_TOP + radius, GameConfig.ARENA_BOTTOM - radius)
	)


func _draw() -> void:
	var pal: Dictionary = GameConfig.get_biome_palette(current_biome)
	var wall_outer: Color = pal["wall_outer"]
	var wall_deep: Color = pal["wall_deep"]
	var wall_mid: Color = pal["wall_mid"]
	var wall_rim: Color = pal["wall_rim"]
	var floor_base: Color = pal["floor_base"]
	var floor_dark: Color = pal["floor_dark"]
	var pebble_light: Color = pal["pebble_light"]
	var pebble_dark: Color = pal["pebble_dark"]
	var crack_col: Color = pal["crack_color"]

	# 1. Outer cave abyss backdrop (generous padding so camera shake never reveals empty void)
	draw_rect(Rect2(-600.0, -500.0, GameConfig.ARENA_WIDTH + 1200.0, GameConfig.ARENA_HEIGHT + 1000.0), wall_outer, true)
	draw_rect(Rect2(-120.0, -120.0, GameConfig.ARENA_WIDTH + 240.0, GameConfig.ARENA_HEIGHT + 240.0), wall_deep, true)

	# 2. Playable flat-matte cavern stone floor
	var play_rect: Rect2 = GameConfig.get_arena_rect()
	draw_rect(play_rect, floor_base, true)

	# Subtle darker inner border shadow hugging the cave wall perimeter
	var inset: float = 28.0
	draw_rect(Rect2(play_rect.position.x, play_rect.position.y, play_rect.size.x, inset), Color(floor_dark.r, floor_dark.g, floor_dark.b, 0.55), true)
	draw_rect(Rect2(play_rect.position.x, play_rect.end.y - inset, play_rect.size.x, inset), Color(floor_dark.r, floor_dark.g, floor_dark.b, 0.55), true)
	draw_rect(Rect2(play_rect.position.x, play_rect.position.y, inset, play_rect.size.y), Color(floor_dark.r, floor_dark.g, floor_dark.b, 0.55), true)
	draw_rect(Rect2(play_rect.end.x - inset, play_rect.position.y, inset, play_rect.size.y), Color(floor_dark.r, floor_dark.g, floor_dark.b, 0.55), true)

	# 3. Clean matte floor stone pebbles
	for peb in _floor_pebbles:
		var pos: Vector2 = peb["pos"]
		var rx: float = float(peb["rx"])
		var ry: float = float(peb["ry"])
		var col: Color = pebble_light if bool(peb["light"]) else pebble_dark
		var pts: PackedVector2Array = PackedVector2Array()
		for k in range(6):
			var a: float = (float(k) / 6.0) * TAU
			pts.append(pos + Vector2(cos(a) * rx, sin(a) * ry))
		draw_colored_polygon(pts, col)

	# 4. Crisp cave floor cracks
	for cr in _floor_cracks:
		draw_polyline(cr, Color(floor_dark.r * 0.72, floor_dark.g * 0.72, floor_dark.b * 0.72, 0.8), 2.2, true)

	# 5. Biome signature floor veins (Ember magma veins / Venom emerald fissures, thick black casing!)
	if current_biome != "fungal":
		for bcr in _biome_cracks:
			draw_polyline(bcr, GameConfig.COL_OUTLINE, 8.2, true)
			draw_polyline(bcr, crack_col, 3.8, true)

	# 6. Layered Rocky Cave Walls framing the exact physical boundary
	var rim_pad: float = 42.0
	var top_wall: PackedVector2Array = _wall_bumps_top.duplicate()
	top_wall.append(Vector2(GameConfig.ARENA_RIGHT + 40.0, GameConfig.ARENA_TOP - rim_pad))
	top_wall.append(Vector2(GameConfig.ARENA_LEFT - 40.0, GameConfig.ARENA_TOP - rim_pad))
	draw_colored_polygon(top_wall, wall_mid)

	var bot_wall: PackedVector2Array = _wall_bumps_bottom.duplicate()
	bot_wall.append(Vector2(GameConfig.ARENA_RIGHT + 40.0, GameConfig.ARENA_BOTTOM + rim_pad))
	bot_wall.append(Vector2(GameConfig.ARENA_LEFT - 40.0, GameConfig.ARENA_BOTTOM + rim_pad))
	draw_colored_polygon(bot_wall, wall_mid)

	var left_wall: PackedVector2Array = _wall_bumps_left.duplicate()
	left_wall.append(Vector2(GameConfig.ARENA_LEFT - rim_pad, GameConfig.ARENA_BOTTOM + 40.0))
	left_wall.append(Vector2(GameConfig.ARENA_LEFT - rim_pad, GameConfig.ARENA_TOP - 40.0))
	draw_colored_polygon(left_wall, wall_mid)

	var right_wall: PackedVector2Array = _wall_bumps_right.duplicate()
	right_wall.append(Vector2(GameConfig.ARENA_RIGHT + rim_pad, GameConfig.ARENA_BOTTOM + 40.0))
	right_wall.append(Vector2(GameConfig.ARENA_RIGHT + rim_pad, GameConfig.ARENA_TOP - 40.0))
	draw_colored_polygon(right_wall, wall_mid)

	# Inner bevel rim highlight & crisp thick black comic border on exact physical boundary
	draw_rect(play_rect.grow(5.0), wall_rim, false, 10.0)
	draw_rect(play_rect, GameConfig.COL_OUTLINE, false, 4.5)
