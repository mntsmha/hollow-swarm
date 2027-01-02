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

# Deterministic pre-baked cavern geometry (drawn once per wave into Godot's CanvasItem cache = 60 FPS!)
var _floor_tiles: Array[Dictionary] = []
var _floor_pebbles: Array[Dictionary] = []
var _floor_cracks: Array[Dictionary] = []
var _biome_cracks: Array[PackedVector2Array] = []
var _wall_boulders_deep: Array[Dictionary] = []
var _wall_boulders_mid: Array[Dictionary] = []
var _wall_boulders_front: Array[Dictionary] = []
var _corner_crags: Array[Dictionary] = []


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
	var thick: float = 300.0

	var slabs: Array[PackedVector2Array] = [
		PackedVector2Array([Vector2(l - thick, t - thick), Vector2(r + thick, t - thick), Vector2(r + thick, t), Vector2(l - thick, t)]),
		PackedVector2Array([Vector2(l - thick, b), Vector2(r + thick, b), Vector2(r + thick, b + thick), Vector2(l - thick, b + thick)]),
		PackedVector2Array([Vector2(l - thick, t), Vector2(l, t), Vector2(l, b), Vector2(l - thick, b)]),
		PackedVector2Array([Vector2(r, t), Vector2(r + thick, t), Vector2(r + thick, b), Vector2(r, b)]),
	]

	for poly in slabs:
		var cp: CollisionPolygon2D = CollisionPolygon2D.new()
		cp.polygon = poly
		_walls_body.add_child(cp)


func _make_boulder_spec(rng: RandomNumberGenerator, center: Vector2, rx: float, ry: float, tier: int, allow_moss: bool, has_shadow: bool) -> Dictionary:
	var verts: int = 8
	var phase: float = rng.randf() * TAU
	var body: PackedVector2Array = PackedVector2Array()
	var hi: PackedVector2Array = PackedVector2Array()
	var shade: PackedVector2Array = PackedVector2Array()

	for v in range(verts):
		var a: float = phase + (float(v) / float(verts)) * TAU + rng.randf_range(-0.14, 0.14)
		var j: float = rng.randf_range(0.86, 1.09)
		var pt: Vector2 = center + Vector2(cos(a) * rx * j, sin(a) * ry * j)
		body.append(pt)
		hi.append(center + Vector2(-rx * 0.16, -ry * 0.22) + Vector2(cos(a) * rx * j * 0.62, sin(a) * ry * j * 0.50))

	# Lower-right flat cel shadow band (strictly convex lower crescent, zero self-intersection!)
	for s in range(7):
		var sa: float = lerpf(-0.08, PI + 0.08, float(s) / 6.0)
		shade.append(center + Vector2(cos(sa) * rx * 0.84, sin(sa) * ry * 0.84))
	shade.append(center + Vector2(-rx * 0.28, ry * 0.14))
	shade.append(center + Vector2(rx * 0.32, ry * 0.06))
	shade = Geometry2D.convex_hull(shade)

	var crack: PackedVector2Array = PackedVector2Array()
	if rx > 24.0:
		crack.append(center + Vector2(-rx * 0.26, -ry * 0.08))
		crack.append(center + Vector2(rx * 0.04, ry * 0.09))
		crack.append(center + Vector2(rx * 0.24, -ry * 0.02))

	var moss: PackedVector2Array = PackedVector2Array()
	if allow_moss and rng.randf() < 0.30:
		var mc: Vector2 = center + Vector2(-rx * 0.14, -ry * 0.44)
		for m in range(7):
			var ma: float = (float(m) / 7.0) * TAU
			moss.append(mc + Vector2(cos(ma) * rx * 0.36, sin(ma) * ry * 0.20))

	var closed: PackedVector2Array = body.duplicate()
	closed.append(body[0])

	var shadow_poly: PackedVector2Array = PackedVector2Array()
	if has_shadow:
		for pt in body:
			shadow_poly.append(pt + Vector2(0.0, 7.0))

	return {
		"body": body,
		"closed": closed,
		"hi": hi,
		"shade": shade,
		"crack": crack,
		"moss": moss,
		"shadow": shadow_poly,
		"shade_var": rng.randi_range(0, 2),
		"tier": tier,
	}


func _generate_static_cavern_details() -> void:
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = 420719

	var l: float = GameConfig.ARENA_LEFT
	var t: float = GameConfig.ARENA_TOP
	var r: float = GameConfig.ARENA_RIGHT
	var b: float = GameConfig.ARENA_BOTTOM

	# 1. Subtle calm earthen/stone floor flagstones (matte, low-contrast, clean readability)
	_floor_tiles.clear()
	var tile_w: float = 124.0
	var tile_h: float = 96.0
	var row_i: int = 0
	var ty: float = t + 8.0
	while ty < b - 16.0:
		var tx: float = l + 8.0 + (tile_w * 0.5 if (row_i % 2 == 1) else 0.0)
		while tx < r - 16.0:
			if rng.randf() < 0.42:
				var w: float = minf(tile_w - 18.0, (r - 12.0) - tx)
				var h: float = minf(tile_h - 16.0, (b - 12.0) - ty)
				if w > 34.0 and h > 28.0:
					_floor_tiles.append({
						"rect": Rect2(tx + rng.randf_range(-4.0, 4.0), ty + rng.randf_range(-4.0, 4.0), w, h),
						"bright": rng.randf() < 0.45,
					})
			tx += tile_w
		ty += tile_h
		row_i += 1

	# 2. Clean outlined cartoon pebbles on floor
	_floor_pebbles.clear()
	for i in range(62):
		var px: float = rng.randf_range(l + 28.0, r - 28.0)
		var py: float = rng.randf_range(t + 28.0, b - 28.0)
		var count: int = 2 if (i % 4 == 0) else 1
		for s in range(count):
			var ox: float = 0.0 if s == 0 else rng.randf_range(-11.0, 11.0)
			var oy: float = 0.0 if s == 0 else rng.randf_range(-8.0, 8.0)
			var prx: float = (4.0 if s == 0 else 2.6) + rng.randf_range(0.0, 2.8)
			var pry: float = prx * rng.randf_range(0.60, 0.78)
			var rot: float = rng.randf_range(-0.45, 0.45)
			var pts: PackedVector2Array = PackedVector2Array()
			for k in range(8):
				var a: float = (float(k) / 8.0) * TAU
				pts.append(Vector2(px + ox, py + oy) + Vector2(cos(a) * prx, sin(a) * pry).rotated(rot))
			var closed: PackedVector2Array = pts.duplicate()
			closed.append(pts[0])
			_floor_pebbles.append({
				"poly": pts,
				"closed": closed,
				"center": Vector2(px + ox, py + oy),
				"rx": prx,
				"ry": pry,
				"light": ((i + s) % 2 == 0),
			})

	# 3. Subtle clean cartoon cracks on floor (with faint pale bevel just like original web art)
	_floor_cracks.clear()
	for j in range(28):
		var start: Vector2 = Vector2(rng.randf_range(l + 44.0, r - 44.0), rng.randf_range(t + 44.0, b - 44.0))
		var ang: float = rng.randf() * TAU
		var mid: Vector2 = start + Vector2(cos(ang), sin(ang)) * rng.randf_range(12.0, 24.0)
		var end_pt: Vector2 = mid + Vector2(cos(ang + rng.randf_range(-0.65, 0.65)), sin(ang + rng.randf_range(-0.65, 0.65))) * rng.randf_range(10.0, 20.0)
		var branch: PackedVector2Array = PackedVector2Array()
		if j % 3 == 0:
			var ba: float = ang + (0.95 if rng.randf() > 0.5 else -0.95)
			branch = PackedVector2Array([mid, mid + Vector2(cos(ba), sin(ba)) * rng.randf_range(7.0, 13.0)])
		_floor_cracks.append({
			"pts": PackedVector2Array([start, mid, end_pt]),
			"branch": branch,
		})

	# 4. Accent biome floor cracks (Ember magma veins / Venom emerald fissures)
	_biome_cracks.clear()
	var cx: float = GameConfig.ARENA_CENTER.x
	var cy: float = GameConfig.ARENA_CENTER.y
	for i in range(6):
		var a: float = (float(i) / 6.0) * TAU + 0.35
		var s: Vector2 = Vector2(cx + cos(a) * GameConfig.ARENA_PLAY_WIDTH * 0.22, cy + sin(a) * GameConfig.ARENA_PLAY_HEIGHT * 0.22)
		var m: Vector2 = s + Vector2(cos(a + 0.3) * 90.0, sin(a + 0.3) * 70.0)
		var e: Vector2 = m + Vector2(cos(a - 0.25) * 110.0, sin(a - 0.25) * 85.0)
		_biome_cracks.append(PackedVector2Array([s, m, e]))

	# 5. Thick 3-Tier Stacked Rocky Cave Walls wrapping all 4 edges & covering exterior completely!
	_wall_boulders_deep.clear()
	_wall_boulders_mid.clear()
	_wall_boulders_front.clear()
	_corner_crags.clear()

	# Deep outer boulder tiers (3 thick overlapping bands beyond every wall so zero empty gray void exists!)
	for row in range(3):
		var dist_out: float = 128.0 + float(row) * 96.0
		var x: float = l - 340.0
		while x <= r + 340.0:
			_wall_boulders_deep.append(_make_boulder_spec(rng, Vector2(x + rng.randf_range(-20.0, 20.0), t - dist_out + rng.randf_range(-16.0, 16.0)), rng.randf_range(62.0, 82.0), rng.randf_range(48.0, 64.0), 0, false, false))
			_wall_boulders_deep.append(_make_boulder_spec(rng, Vector2(x + rng.randf_range(-20.0, 20.0), b + dist_out + rng.randf_range(-16.0, 16.0)), rng.randf_range(62.0, 82.0), rng.randf_range(48.0, 64.0), 0, false, false))
			x += 94.0

		var y: float = t - 40.0
		while y <= b + 40.0:
			_wall_boulders_deep.append(_make_boulder_spec(rng, Vector2(l - dist_out + rng.randf_range(-16.0, 16.0), y + rng.randf_range(-20.0, 20.0)), rng.randf_range(48.0, 64.0), rng.randf_range(62.0, 82.0), 0, false, false))
			_wall_boulders_deep.append(_make_boulder_spec(rng, Vector2(r + dist_out + rng.randf_range(-16.0, 16.0), y + rng.randf_range(-20.0, 20.0)), rng.randf_range(48.0, 64.0), rng.randf_range(62.0, 82.0), 0, false, false))
			y += 94.0

	# Mid wall boulder tier (tightly packed chunky rock wall shoulder)
	var mx: float = l - 80.0
	while mx <= r + 80.0:
		_wall_boulders_mid.append(_make_boulder_spec(rng, Vector2(mx + rng.randf_range(-14.0, 14.0), t - rng.randf_range(56.0, 74.0)), rng.randf_range(48.0, 62.0), rng.randf_range(36.0, 48.0), 1, true, true))
		_wall_boulders_mid.append(_make_boulder_spec(rng, Vector2(mx + rng.randf_range(-14.0, 14.0), b + rng.randf_range(56.0, 74.0)), rng.randf_range(48.0, 62.0), rng.randf_range(36.0, 48.0), 1, true, true))
		mx += 70.0

	var my: float = t - 20.0
	while my <= b + 20.0:
		_wall_boulders_mid.append(_make_boulder_spec(rng, Vector2(l - rng.randf_range(56.0, 74.0), my + rng.randf_range(-14.0, 14.0)), rng.randf_range(36.0, 48.0), rng.randf_range(48.0, 62.0), 1, true, true))
		_wall_boulders_mid.append(_make_boulder_spec(rng, Vector2(r + rng.randf_range(56.0, 74.0), my + rng.randf_range(-14.0, 14.0)), rng.randf_range(36.0, 48.0), rng.randf_range(48.0, 62.0), 1, true, true))
		my += 70.0

	# Front wall boulders hugging the exact playable boundary with crisp 3.5px black outlines
	var fx: float = l - 24.0
	while fx <= r + 24.0:
		_wall_boulders_front.append(_make_boulder_spec(rng, Vector2(fx + rng.randf_range(-10.0, 10.0), t - rng.randf_range(12.0, 22.0)), rng.randf_range(34.0, 46.0), rng.randf_range(24.0, 32.0), 2, true, true))
		_wall_boulders_front.append(_make_boulder_spec(rng, Vector2(fx + rng.randf_range(-10.0, 10.0), b + rng.randf_range(12.0, 22.0)), rng.randf_range(34.0, 46.0), rng.randf_range(24.0, 32.0), 2, true, true))
		fx += 54.0

	var fy: float = t - 12.0
	while fy <= b + 12.0:
		_wall_boulders_front.append(_make_boulder_spec(rng, Vector2(l - rng.randf_range(12.0, 22.0), fy + rng.randf_range(-10.0, 10.0)), rng.randf_range(24.0, 32.0), rng.randf_range(34.0, 46.0), 2, true, true))
		_wall_boulders_front.append(_make_boulder_spec(rng, Vector2(r + rng.randf_range(12.0, 22.0), fy + rng.randf_range(-10.0, 10.0)), rng.randf_range(24.0, 32.0), rng.randf_range(34.0, 46.0), 2, true, true))
		fy += 54.0

	# 4 Chunky Corner Crags sealing the 4 corners tightly
	for c_pos in [
		Vector2(l - 14.0, t - 14.0),
		Vector2(r + 14.0, t - 14.0),
		Vector2(l - 14.0, b + 14.0),
		Vector2(r + 14.0, b + 14.0),
	]:
		_corner_crags.append(_make_boulder_spec(rng, c_pos, 50.0, 44.0, 2, true, true))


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


func _draw_boulder_item(spec: Dictionary, base_col: Color, hi_col: Color, shade_col: Color, moss_col: Color, outline_w: float) -> void:
	var shadow_poly: PackedVector2Array = spec["shadow"]
	if shadow_poly.size() >= 3:
		draw_colored_polygon(shadow_poly, Color(0.043, 0.039, 0.047, 0.36))

	var body: PackedVector2Array = spec["body"]
	draw_colored_polygon(body, base_col)

	var shade: PackedVector2Array = spec["shade"]
	if shade.size() >= 3:
		draw_colored_polygon(shade, shade_col)

	var hi: PackedVector2Array = spec["hi"]
	if hi.size() >= 3:
		draw_colored_polygon(hi, hi_col)

	var crack: PackedVector2Array = spec["crack"]
	if crack.size() >= 2:
		draw_polyline(crack, Color(0.043, 0.039, 0.047, 0.52), 2.0, true)

	var moss: PackedVector2Array = spec["moss"]
	if moss.size() >= 3:
		draw_colored_polygon(moss, moss_col)
		var m_closed: PackedVector2Array = moss.duplicate()
		m_closed.append(moss[0])
		draw_polyline(m_closed, GameConfig.COL_OUTLINE, 2.0, true)

	var closed: PackedVector2Array = spec["closed"]
	draw_polyline(closed, GameConfig.COL_OUTLINE, outline_w, true)


func _draw() -> void:
	var pal: Dictionary = GameConfig.get_biome_palette(current_biome)
	var wall_outer: Color = pal["wall_outer"]
	var wall_deep: Color = pal["wall_deep"]
	var wall_deep_hi: Color = pal["wall_deep_hi"]
	var wall_deep_shade: Color = pal["wall_deep_shade"]
	var wall_mid: Color = pal["wall_mid"]
	var wall_mid_hi: Color = pal["wall_mid_hi"]
	var wall_mid_shade: Color = pal["wall_mid_shade"]
	var wall_rim: Color = pal["wall_rim"]
	var wall_rim_hi: Color = pal["wall_rim_hi"]
	var wall_rim_shade: Color = pal["wall_rim_shade"]
	var floor_base: Color = pal["floor_base"]
	var floor_light: Color = pal["floor_light"]
	var floor_tile: Color = pal["floor_tile"]
	var floor_dark: Color = pal["floor_dark"]
	var pebble_light: Color = pal["pebble_light"]
	var pebble_dark: Color = pal["pebble_dark"]
	var crack_col: Color = pal["crack_color"]
	var moss_col: Color = pal["moss_color"]

	# 1. Deep cavern abyss fill extending far outside viewport bounds (zero empty void!)
	draw_rect(Rect2(-900.0, -700.0, GameConfig.ARENA_WIDTH + 1800.0, GameConfig.ARENA_HEIGHT + 1400.0), wall_outer, true)

	# 2. Clean Matte Earthen/Stone Playable Cave Floor
	var play_rect: Rect2 = GameConfig.get_arena_rect()
	draw_rect(play_rect.grow(10.0), floor_base, true)

	# Subtle matte flagstones for grounded cavern texture (calm, low contrast)
	for tile in _floor_tiles:
		var rct: Rect2 = tile["rect"]
		var t_col: Color = floor_light if bool(tile["bright"]) else floor_tile
		draw_rect(rct, Color(t_col.r, t_col.g, t_col.b, 0.58), true)
		draw_rect(rct, Color(floor_dark.r, floor_dark.g, floor_dark.b, 0.32), false, 1.5)

	# Soft inner contact shadow cast by surrounding cave walls onto floor perimeter
	var sh_w: float = 24.0
	var sh_col: Color = Color(0.043, 0.039, 0.047, 0.24)
	draw_rect(Rect2(play_rect.position.x, play_rect.position.y, play_rect.size.x, sh_w), sh_col, true)
	draw_rect(Rect2(play_rect.position.x, play_rect.end.y - sh_w * 0.7, play_rect.size.x, sh_w * 0.7), sh_col, true)
	draw_rect(Rect2(play_rect.position.x, play_rect.position.y, sh_w * 0.85, play_rect.size.y), sh_col, true)
	draw_rect(Rect2(play_rect.end.x - sh_w * 0.85, play_rect.position.y, sh_w * 0.85, play_rect.size.y), sh_col, true)

	# 3. Subtle cartoon floor cracks (with delicate light bevel)
	for cr in _floor_cracks:
		var pts: PackedVector2Array = cr["pts"]
		var bevel: PackedVector2Array = PackedVector2Array()
		for pt in pts:
			bevel.append(pt + Vector2(0.0, 1.4))
		draw_polyline(bevel, Color(0.94, 0.90, 0.82, 0.07), 1.8, true)
		draw_polyline(pts, Color(0.07, 0.055, 0.08, 0.36), 1.8, true)
		var br: PackedVector2Array = cr["branch"]
		if br.size() >= 2:
			draw_polyline(br, Color(0.07, 0.055, 0.08, 0.34), 1.6, true)

	# 4. Crisp flat-matte cartoon pebbles with subtle outline and highlight dot
	for peb in _floor_pebbles:
		var poly: PackedVector2Array = peb["poly"]
		var closed: PackedVector2Array = peb["closed"]
		var col: Color = pebble_light if bool(peb["light"]) else pebble_dark
		draw_colored_polygon(poly, col)
		draw_polyline(closed, Color(0.043, 0.039, 0.047, 0.50), 1.7, true)
		if float(peb["rx"]) > 4.2:
			var cpos: Vector2 = peb["center"]
			draw_circle(cpos + Vector2(-float(peb["rx"]) * 0.24, -float(peb["ry"]) * 0.24), 1.4, Color(0.94, 0.90, 0.82, 0.16))

	# 5. Biome signature floor veins (Ember magma veins / Venom emerald fissures, thick black casing!)
	if current_biome != "fungal":
		for bcr in _biome_cracks:
			draw_polyline(bcr, GameConfig.COL_OUTLINE, 8.2, true)
			draw_polyline(bcr, crack_col, 3.8, true)

	# 6. Thick 3-Tier Stacked Rocky Cave Walls wrapping all 4 edges + Corner Crags (3px+ black outlines!)
	for sp in _wall_boulders_deep:
		var v: int = int(sp["shade_var"])
		var b_c: Color = wall_deep.lightened(0.05) if v == 1 else (wall_deep.darkened(0.06) if v == 2 else wall_deep)
		_draw_boulder_item(sp, b_c, wall_deep_hi, wall_deep_shade, moss_col, 3.2)

	for sp in _wall_boulders_mid:
		var v: int = int(sp["shade_var"])
		var b_c: Color = wall_mid.lightened(0.05) if v == 1 else (wall_mid.darkened(0.05) if v == 2 else wall_mid)
		_draw_boulder_item(sp, b_c, wall_mid_hi, wall_mid_shade, moss_col, 3.4)

	for sp in _wall_boulders_front:
		var v: int = int(sp["shade_var"])
		var b_c: Color = wall_rim.lightened(0.06) if v == 1 else (wall_rim.darkened(0.07) if v == 2 else wall_rim)
		_draw_boulder_item(sp, b_c, wall_rim_hi, wall_rim_shade, moss_col, 3.6)

	for sp in _corner_crags:
		_draw_boulder_item(sp, wall_rim.lightened(0.04), wall_rim_hi, wall_rim_shade, moss_col, 3.8)
