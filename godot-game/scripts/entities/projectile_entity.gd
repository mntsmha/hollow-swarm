class_name ProjectileEntity
extends Node2D

var is_player: bool = true
var owner_player_id: int = 1
var style: String = "spine" # spine, ember, venom, ricochet_bolt, magma_shell, plague_orb, enemy_acid, enemy_ember, enemy_pebble, enemy_sniper
var velocity: Vector2 = Vector2.ZERO
var radius: float = 7.0
var damage: int = 12
var knockback: float = 160.0
var lifetime: float = 0.65
var pierce_left: int = 0
var bounces_left: int = 0
var splash_radius: float = 0.0
var leaves_fire_pool: bool = false
var is_crit: bool = false
var alive: bool = true
var hit_ids: Dictionary = {}

var _tail: Line2D
var _tail_pts: Array[Vector2] = []


func configure(params: Dictionary) -> void:
	is_player = bool(params.get("is_player", true))
	owner_player_id = int(params.get("owner_player_id", 1))
	style = str(params.get("style", "spine"))
	global_position = params.get("pos", Vector2.ZERO)
	velocity = params.get("vel", Vector2.RIGHT * 500.0)
	radius = float(params.get("radius", 7.0))
	damage = int(params.get("damage", 12))
	knockback = float(params.get("knockback", 160.0))
	lifetime = float(params.get("lifetime", 0.65))
	pierce_left = int(params.get("pierce", 0))
	bounces_left = int(params.get("bounces", 0))
	splash_radius = float(params.get("splash_radius", 0.0))
	leaves_fire_pool = bool(params.get("leaves_fire_pool", false))
	is_crit = bool(params.get("is_crit", false))
	rotation = velocity.angle()
	z_index = 8

	if _tail == null:
		_tail = Line2D.new()
		_tail.top_level = true
		_tail.z_index = 7
		_tail.width = maxf(4.0, radius * 1.15)
		var c: Curve = Curve.new()
		c.add_point(Vector2(0.0, 0.0))
		c.add_point(Vector2(1.0, 1.0))
		_tail.width_curve = c
		add_child(_tail)

	var col: Color = _get_core_color()
	var g: Gradient = Gradient.new()
	g.colors = PackedColorArray([Color(col.r, col.g, col.b, 0.0), Color(col.r, col.g, col.b, 0.72)])
	_tail.gradient = g
	_tail_pts = [global_position]
	queue_redraw()


func step_physics(dt: float, world_2d: World2D) -> Dictionary:
	if not alive:
		return {"hit_wall": false, "bounced": false, "pos": global_position}

	lifetime -= dt
	if lifetime <= 0.0:
		alive = false
		return {"hit_wall": false, "bounced": false, "pos": global_position}

	var prev_pos: Vector2 = global_position
	var next_pos: Vector2 = prev_pos + velocity * dt

	# Real Godot 2D Physics Raycast against StaticBody2D walls & polygonal rocks!
	var space: PhysicsDirectSpaceState2D = world_2d.direct_space_state
	var query: PhysicsRayQueryParameters2D = PhysicsRayQueryParameters2D.create(prev_pos, next_pos, GameConfig.LAYER_WALLS)
	var hit: Dictionary = space.intersect_ray(query)

	if not hit.is_empty():
		var hit_pos: Vector2 = hit["position"]
		var hit_norm: Vector2 = hit["normal"]
		if bounces_left > 0:
			bounces_left -= 1
			velocity = velocity.bounce(hit_norm)
			global_position = hit_pos + hit_norm * (radius + 2.0)
			rotation = velocity.angle()
			lifetime = maxf(lifetime, 0.35)
			hit_ids.clear() # Bounced ricochet arrow can strike again!
			_push_tail()
			return {"hit_wall": true, "bounced": true, "pos": hit_pos, "normal": hit_norm}
		else:
			global_position = hit_pos
			alive = false
			return {"hit_wall": true, "bounced": false, "pos": hit_pos, "normal": hit_norm}

	global_position = next_pos
	_push_tail()
	return {"hit_wall": false, "bounced": false, "pos": global_position}


func _push_tail() -> void:
	_tail_pts.append(global_position)
	while _tail_pts.size() > 6:
		_tail_pts.pop_front()
	if _tail != null:
		_tail.points = PackedVector2Array(_tail_pts)


func _get_core_color() -> Color:
	match style:
		"ember", "magma_shell", "enemy_ember":
			return GameConfig.COL_EMBER_BRIGHT
		"venom", "plague_orb", "enemy_acid":
			return GameConfig.COL_VENOM_BRIGHT
		"ricochet_bolt":
			return Color("#62e8ff")
		"enemy_sniper":
			return Color("#ff5252")
		"enemy_pebble":
			return Color("#a67c52")
		_:
			return Color("#fff5dc")


func _get_outer_color() -> Color:
	match style:
		"ember", "magma_shell", "enemy_ember":
			return GameConfig.COL_EMBER
		"venom", "plague_orb", "enemy_acid":
			return GameConfig.COL_VENOM
		"ricochet_bolt":
			return Color("#1c8ea6")
		"enemy_sniper":
			return Color("#b51f2d")
		"enemy_pebble":
			return Color("#6b503a")
		_:
			return GameConfig.COL_WARM_BONE


func _draw() -> void:
	var outer: Color = _get_outer_color()
	var core: Color = _get_core_color()

	if style == "spine" or style == "ricochet_bolt" or style == "enemy_sniper":
		var len_x: float = radius * (2.6 if style == "enemy_sniper" else 2.2)
		var wid_y: float = radius * 0.85
		var poly: PackedVector2Array = PackedVector2Array([
			Vector2(len_x, 0.0),
			Vector2(-len_x * 0.55, -wid_y),
			Vector2(-len_x * 0.9, 0.0),
			Vector2(-len_x * 0.55, wid_y),
		])
		draw_colored_polygon(poly, outer)
		var closed: PackedVector2Array = poly.duplicate()
		closed.append(poly[0])
		draw_polyline(closed, GameConfig.COL_OUTLINE, 3.0, true)
		draw_circle(Vector2(len_x * 0.2, 0.0), wid_y * 0.55, core)
	else:
		draw_circle(Vector2.ZERO, radius + 2.8, GameConfig.COL_OUTLINE)
		draw_circle(Vector2.ZERO, radius, outer)
		draw_circle(Vector2(radius * 0.18, -radius * 0.15), radius * 0.52, core)
