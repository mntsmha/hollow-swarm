class_name PowerUpPickup
extends Node2D

var kind: String = "stealth" # stealth, clone, shield, mega_bomb
var lifetime: float = GameConfig.POWERUP_LIFETIME
var max_lifetime: float = GameConfig.POWERUP_LIFETIME
var bob_seed: float = 0.0
var alive: bool = true

var _icon_spr: Sprite2D

static var _icons: Dictionary = {}


func configure(pos: Vector2, p_kind: String) -> void:
	global_position = pos
	kind = p_kind
	lifetime = GameConfig.POWERUP_LIFETIME
	max_lifetime = GameConfig.POWERUP_LIFETIME
	bob_seed = randf() * TAU
	z_index = 6

	if _icon_spr == null:
		_icon_spr = Sprite2D.new()
		add_child(_icon_spr)

	var icon_path: String = _get_icon_path(kind)
	if not _icons.has(icon_path):
		_icons[icon_path] = load(icon_path)
	var tex: Texture2D = _icons[icon_path] as Texture2D
	_icon_spr.texture = tex
	if tex != null:
		var sz: Vector2 = tex.get_size()
		var sc: float = 28.0 / maxf(1.0, maxf(sz.x, sz.y))
		_icon_spr.scale = Vector2(sc, sc)
	queue_redraw()


func _get_icon_path(k: String) -> String:
	match k:
		"stealth": return "res://assets/icons/stealth.svg"
		"clone": return "res://assets/icons/clone.svg"
		"shield": return "res://assets/icons/shield.svg"
		_: return "res://assets/icons/bomb.svg"


func get_kind_color() -> Color:
	match kind:
		"stealth": return GameConfig.COL_STEALTH_PURPLE
		"clone": return GameConfig.COL_CLONE_CYAN
		"shield": return GameConfig.COL_SHIELD_BLUE
		_: return GameConfig.COL_BOMB_RED


func step_pickup(dt: float, players: Array) -> PlayerActor:
	if not alive:
		return null
	lifetime -= dt
	if lifetime <= 0.0:
		alive = false
		return null

	var bob: float = sin((max_lifetime - lifetime) * 4.5 + bob_seed) * 4.5
	if _icon_spr != null:
		_icon_spr.position = Vector2(0.0, bob)
		if lifetime < GameConfig.POWERUP_WARN_BLINK:
			modulate.a = 0.35 + 0.65 * absf(sin(lifetime * 14.0))
		else:
			modulate.a = 1.0

	var reach: float = GameConfig.POWERUP_PICKUP_RADIUS + 14.0
	for p in players:
		if not is_instance_valid(p) or not p.is_alive() or p.is_clone:
			continue
		if global_position.distance_squared_to(p.global_position) <= reach * reach:
			alive = false
			return p

	queue_redraw()
	return null


func _draw() -> void:
	var col: Color = get_kind_color()
	var bob: float = sin((max_lifetime - lifetime) * 4.5 + bob_seed) * 4.5
	# Ground shadow
	draw_circle(Vector2(0.0, 20.0), 14.0, Color(0.043, 0.039, 0.047, 0.36))
	# Crisp flat matte badge ring
	draw_circle(Vector2(0.0, bob), 21.0, GameConfig.COL_OUTLINE)
	draw_circle(Vector2(0.0, bob), 17.5, Color("#241e2c"))
	draw_arc(Vector2(0.0, bob), 17.5, -PI * 0.5, -PI * 0.5 + TAU * clampf(lifetime / max_lifetime, 0.0, 1.0), 28, col, 3.6, true)
