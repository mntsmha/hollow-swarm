class_name GameCamera
extends Camera2D

var trauma: float = 0.0
var shake_dir: Vector2 = Vector2.ZERO
var _noise_t: float = 0.0
var _target_pos: Vector2 = GameConfig.ARENA_CENTER


func _ready() -> void:
	position = GameConfig.ARENA_CENTER
	position_smoothing_enabled = false
	enabled = true
	zoom = Vector2(1.0, 1.0)


func set_follow_target(pos: Vector2) -> void:
	_target_pos = pos


func snap_to(pos: Vector2) -> void:
	_target_pos = pos
	position = _clamped_camera_pos(pos)
	offset = Vector2.ZERO


func add_trauma(amount: float, dir: Vector2 = Vector2.ZERO) -> void:
	if not bool(SaveManager.settings.get("screen_shake", true)):
		return
	trauma = minf(1.0, trauma + amount)
	if dir.length_squared() > 0.01:
		shake_dir = dir.normalized() * minf(1.0, amount * 2.5)


func _process(delta: float) -> void:
	var dt: float = minf(delta, 0.05)
	var desired: Vector2 = _clamped_camera_pos(_target_pos)
	var follow_t: float = 1.0 - exp(-9.5 * dt)
	position = position.lerp(desired, follow_t)

	if trauma > 0.001 and bool(SaveManager.settings.get("screen_shake", true)):
		_noise_t += dt * 42.0
		var shake_mag: float = trauma * trauma * 19.0
		var ox: float = sin(_noise_t * 1.9) * cos(_noise_t * 0.7) * shake_mag + shake_dir.x * 10.0 * trauma
		var oy: float = cos(_noise_t * 2.3) * sin(_noise_t * 0.9) * shake_mag + shake_dir.y * 10.0 * trauma
		offset = Vector2(ox, oy)
		trauma = maxf(0.0, trauma - dt * 2.35)
		shake_dir = shake_dir.lerp(Vector2.ZERO, 1.0 - exp(-12.0 * dt))
	else:
		trauma = 0.0
		offset = offset.lerp(Vector2.ZERO, 1.0 - exp(-18.0 * dt))


func _clamped_camera_pos(pos: Vector2) -> Vector2:
	var vp: Vector2 = get_viewport_rect().size / zoom
	var half_w: float = vp.x * 0.5
	var half_h: float = vp.y * 0.5
	var pad_x: float = 84.0
	var pad_y: float = 84.0
	var min_x: float = -pad_x + half_w
	var max_x: float = GameConfig.ARENA_WIDTH + pad_x - half_w
	var min_y: float = -pad_y + half_h
	var max_y: float = GameConfig.ARENA_HEIGHT + pad_y - half_h
	var cx: float = GameConfig.ARENA_CENTER.x if min_x >= max_x else clampf(pos.x, min_x, max_x)
	var cy: float = GameConfig.ARENA_CENTER.y if min_y >= max_y else clampf(pos.y, min_y, max_y)
	return Vector2(cx, cy)
