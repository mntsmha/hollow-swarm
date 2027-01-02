class_name LootChest
extends Node2D

var shards_reward: int = 55
var spores_reward: int = 18
var heal_fraction: float = 0.25
var opened: bool = false
var age: float = 0.0

var _sprite: Sprite2D

static var _chest_tex: Texture2D = null


func configure(pos: Vector2, p_shards: int, p_spores: int) -> void:
	global_position = pos
	shards_reward = p_shards
	spores_reward = p_spores
	z_index = 6

	if _chest_tex == null:
		_chest_tex = load("res://assets/sprites/boss_chest.png") as Texture2D

	if _sprite == null:
		_sprite = Sprite2D.new()
		_sprite.texture = _chest_tex
		if _chest_tex != null:
			var sz: Vector2 = _chest_tex.get_size()
			var sc: float = 58.0 / maxf(1.0, maxf(sz.x, sz.y))
			_sprite.scale = Vector2(sc, sc)
		add_child(_sprite)

	# Pop-in bounce Tween
	scale = Vector2(0.2, 0.2)
	var tw: Tween = create_tween()
	tw.tween_property(self, "scale", Vector2.ONE, 0.28).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func step_chest(dt: float, players: Array) -> PlayerActor:
	if opened:
		return null
	age += dt
	if _sprite != null:
		_sprite.position.y = sin(age * 4.2) * 3.0
	queue_redraw()

	for p in players:
		if not is_instance_valid(p) or not p.is_alive() or p.is_clone:
			continue
		if global_position.distance_squared_to(p.global_position) <= 44.0 * 44.0:
			opened = true
			return p
	return null


func _draw() -> void:
	var pulse: float = 1.0 + sin(age * 5.0) * 0.08
	draw_circle(Vector2(0.0, 18.0), 22.0, Color(0.043, 0.039, 0.047, 0.42))
	draw_arc(Vector2(0.0, 8.0), 30.0 * pulse, 0.0, TAU, 28, GameConfig.COL_AMBER_BRIGHT, 3.2, true)
