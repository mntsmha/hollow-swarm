class_name StaticRock
extends StaticBody2D

var radius: float = 52.0
var rock_kind: String = "pillar"
var biome_id: String = "fungal"
var rock_polygon: PackedVector2Array = PackedVector2Array()
var ridge_lines: Array[PackedVector2Array] = []
var accent_spots: Array[Dictionary] = []

var _collision_poly: CollisionPolygon2D


func configure(pos: Vector2, p_radius: float, p_kind: String, p_biome: String, p_seed: int) -> void:
	position = pos
	radius = p_radius
	rock_kind = p_kind
	biome_id = p_biome
	collision_layer = GameConfig.LAYER_WALLS
	collision_mask = 0

	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = p_seed

	# Generate 9-vertex irregular polygonal rock silhouette matching physical collision 100%
	var verts: int = 9
	var phase: float = rng.randf() * TAU
	rock_polygon = PackedVector2Array()
	for v in range(verts):
		var angle: float = phase + (float(v) / float(verts)) * TAU + rng.randf_range(-0.11, 0.11)
		var rad: float = radius * rng.randf_range(0.95, 1.05)
		rock_polygon.append(Vector2(cos(angle) * rad, sin(angle) * rad))

	# Internal angular fracture cracks for flat-matte comic texture
	ridge_lines.clear()
	for _c in range(3):
		var a1: float = rng.randf() * TAU
		var a2: float = a1 + rng.randf_range(0.4, 1.1)
		var p1: Vector2 = Vector2(cos(a1), sin(a1)) * (radius * rng.randf_range(0.18, 0.38))
		var pm: Vector2 = Vector2(cos((a1 + a2) * 0.5), sin((a1 + a2) * 0.5)) * (radius * rng.randf_range(0.45, 0.62))
		var p2: Vector2 = Vector2(cos(a2), sin(a2)) * (radius * rng.randf_range(0.68, 0.84))
		ridge_lines.append(PackedVector2Array([p1, pm, p2]))

	# Small biome moss/ember flecks on upper-left rock ledge
	accent_spots.clear()
	for _s in range(3):
		var sa: float = rng.randf_range(-PI * 0.9, -PI * 0.15)
		var sd: float = radius * rng.randf_range(0.32, 0.62)
		accent_spots.append({
			"pos": Vector2(cos(sa) * sd, sin(sa) * sd),
			"rx": rng.randf_range(6.0, 11.0),
			"ry": rng.randf_range(4.0, 7.0),
		})

	if _collision_poly == null:
		_collision_poly = CollisionPolygon2D.new()
		add_child(_collision_poly)
	_collision_poly.polygon = rock_polygon
	queue_redraw()


func _draw() -> void:
	if rock_polygon.size() < 3:
		return

	var pal: Dictionary = GameConfig.get_biome_palette(biome_id)
	var rock_fill: Color = pal["rock_fill"]
	var rock_hi: Color = pal["rock_highlight"]
	var rock_shadow: Color = pal["rock_shadow"]
	var moss_col: Color = pal["moss_color"]
	var moss_hi: Color = pal["moss_hi"]

	# 1. Ground base drop shadow directly beneath rock
	var shadow_poly: PackedVector2Array = PackedVector2Array()
	for pt in rock_polygon:
		shadow_poly.append(pt * 1.05 + Vector2(0.0, 9.0))
	draw_colored_polygon(shadow_poly, Color(0.043, 0.039, 0.047, 0.42))

	# 2. Main angular rock body
	draw_colored_polygon(rock_polygon, rock_fill)

	# 3. Lower-right deep shadow cliff facet (flat matte cel shading)
	var shade_poly: PackedVector2Array = PackedVector2Array()
	for pt in rock_polygon:
		if pt.x + pt.y > -radius * 0.15:
			shade_poly.append(pt * 0.94)
	if shade_poly.size() >= 3:
		var inner_shade: PackedVector2Array = PackedVector2Array([Vector2(-radius * 0.18, radius * 0.08)])
		for pt in shade_poly:
			inner_shade.append(pt)
		inner_shade = Geometry2D.convex_hull(inner_shade)
		if inner_shade.size() >= 3:
			draw_colored_polygon(inner_shade, rock_shadow)

	# 4. Upper-left angular highlight plateau
	var hi_poly: PackedVector2Array = PackedVector2Array()
	for v in range(rock_polygon.size()):
		var pt: Vector2 = rock_polygon[v]
		hi_poly.append(pt * 0.62 + Vector2(-radius * 0.14, -radius * 0.16))
	draw_colored_polygon(hi_poly, rock_hi)

	# 5. Biome moss / ember-crust flecks on top facet
	for spot in accent_spots:
		var sp: Vector2 = spot["pos"]
		var rx: float = float(spot["rx"])
		var ry: float = float(spot["ry"])
		var patch: PackedVector2Array = PackedVector2Array()
		for k in range(7):
			var a: float = (float(k) / 7.0) * TAU
			patch.append(sp + Vector2(cos(a) * rx, sin(a) * ry))
		draw_colored_polygon(patch, moss_col)
		var patch_hi: PackedVector2Array = PackedVector2Array()
		for k in range(7):
			var a: float = (float(k) / 7.0) * TAU
			patch_hi.append(sp + Vector2(-1.5, -1.5) + Vector2(cos(a) * rx * 0.55, sin(a) * ry * 0.55))
		draw_colored_polygon(patch_hi, moss_hi)

	# 6. Etched ridge fracture cracks
	for line_pts in ridge_lines:
		draw_polyline(line_pts, GameConfig.COL_OUTLINE, 2.4, true)

	# 7. Crisp thick black comic ink outline (100% matching CollisionPolygon2D)
	var closed: PackedVector2Array = rock_polygon.duplicate()
	closed.append(rock_polygon[0])
	draw_polyline(closed, GameConfig.COL_OUTLINE, 4.0, true)
