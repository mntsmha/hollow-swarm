class_name HudOverlay
extends Control

signal pause_requested

var _top_bar: HBoxContainer
var _hp_bar: ProgressBar
var _hp_label: Label
var _xp_bar: ProgressBar
var _lvl_label: Label
var _wave_label: Label
var _timer_label: Label
var _shards_label: Label
var _kills_label: Label
var _fps_label: Label
var _pause_btn: Button

var _teammate_panel: PanelContainer
var _teammate_bar: ProgressBar
var _teammate_label: Label

var _combo_panel: PanelContainer
var _combo_label: Label
var _toast_panel: PanelContainer
var _toast_label: Label
var _toast_timer: float = 0.0

var _powerup_badges: Array[Dictionary] = [] # [{kind, ratio, charges}]
var _teammate_arrow_active: bool = false
var _teammate_arrow_pos: Vector2 = Vector2.ZERO
var _teammate_arrow_angle: float = 0.0
var _damage_vignette_alpha: float = 0.0

var _pu_icons: Dictionary = {}


func _ready() -> void:
	UiTheme.set_full_rect(self)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_pu_icons = {
		"stealth": UiTheme.load_tex("res://assets/icons/stealth.svg"),
		"clone": UiTheme.load_tex("res://assets/icons/clone.svg"),
		"shield": UiTheme.load_tex("res://assets/icons/shield.svg"),
		"mega_bomb": UiTheme.load_tex("res://assets/icons/bomb.svg"),
	}
	_build_hud()
	Localization.language_changed.connect(_on_lang_changed)
	_on_lang_changed(Localization.current_lang)


func _build_hud() -> void:
	var margin: MarginContainer = MarginContainer.new()
	margin.add_theme_constant_override("margin_left", 24)
	margin.add_theme_constant_override("margin_right", 24)
	margin.add_theme_constant_override("margin_top", 14)
	margin.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(margin)
	UiTheme.set_top_wide(margin)

	_top_bar = HBoxContainer.new()
	_top_bar.add_theme_constant_override("separation", 14)
	_top_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	margin.add_child(_top_bar)

	# 1. Player Status Panel (HP + XP + Level)
	var status_panel: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(status_panel, Color(0.14, 0.12, 0.17, 0.90), GameConfig.COL_OUTLINE, 3, 12, 12, 8)
	status_panel.custom_minimum_size = Vector2(246.0, 0.0)
	_top_bar.add_child(status_panel)

	var svbox: VBoxContainer = VBoxContainer.new()
	svbox.add_theme_constant_override("separation", 5)
	status_panel.add_child(svbox)

	var hp_row: HBoxContainer = HBoxContainer.new()
	hp_row.add_theme_constant_override("separation", 8)
	svbox.add_child(hp_row)

	var heart_icon: TextureRect = TextureRect.new()
	heart_icon.texture = UiTheme.load_tex("res://assets/icons/heart.svg")
	heart_icon.custom_minimum_size = Vector2(22.0, 22.0)
	heart_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	heart_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	hp_row.add_child(heart_icon)

	_hp_bar = ProgressBar.new()
	_hp_bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_hp_bar.custom_minimum_size = Vector2(130.0, 18.0)
	_hp_bar.show_percentage = false
	_hp_bar.add_theme_stylebox_override("background", UiTheme.make_box(Color("#1a1520"), GameConfig.COL_OUTLINE, 2, 6, 0, 0))
	_hp_bar.add_theme_stylebox_override("fill", UiTheme.make_box(GameConfig.COL_FUNGAL_CRIMSON_HI, GameConfig.COL_OUTLINE, 2, 6, 0, 0))
	hp_row.add_child(_hp_bar)

	_hp_label = UiTheme.make_label("100/100", 15, GameConfig.COL_WARM_BONE)
	_hp_label.custom_minimum_size = Vector2(68.0, 0.0)
	hp_row.add_child(_hp_label)

	var xp_row: HBoxContainer = HBoxContainer.new()
	xp_row.add_theme_constant_override("separation", 8)
	svbox.add_child(xp_row)

	_lvl_label = UiTheme.make_label("Lv 1", 14, GameConfig.COL_AMBER_BRIGHT)
	_lvl_label.custom_minimum_size = Vector2(58.0, 0.0)
	xp_row.add_child(_lvl_label)

	_xp_bar = ProgressBar.new()
	_xp_bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_xp_bar.custom_minimum_size = Vector2(120.0, 12.0)
	_xp_bar.show_percentage = false
	_xp_bar.add_theme_stylebox_override("background", UiTheme.make_box(Color("#1a1520"), GameConfig.COL_OUTLINE, 2, 5, 0, 0))
	_xp_bar.add_theme_stylebox_override("fill", UiTheme.make_box(GameConfig.COL_AMBER_GOLD, GameConfig.COL_OUTLINE, 2, 5, 0, 0))
	xp_row.add_child(_xp_bar)

	# Teammate HP panel (shown only in 2P Co-op)
	_teammate_panel = PanelContainer.new()
	UiTheme.style_panel(_teammate_panel, Color(0.11, 0.16, 0.21, 0.90), GameConfig.COL_P2_RING, 3, 12, 10, 6)
	_teammate_panel.custom_minimum_size = Vector2(170.0, 0.0)
	_teammate_panel.visible = false
	_top_bar.add_child(_teammate_panel)

	var tvbox: VBoxContainer = VBoxContainer.new()
	tvbox.add_theme_constant_override("separation", 4)
	_teammate_panel.add_child(tvbox)
	_teammate_label = UiTheme.make_label("", 14, GameConfig.COL_P2_CAP_HI)
	tvbox.add_child(_teammate_label)
	_teammate_bar = ProgressBar.new()
	_teammate_bar.custom_minimum_size = Vector2(140.0, 13.0)
	_teammate_bar.show_percentage = false
	_teammate_bar.add_theme_stylebox_override("background", UiTheme.make_box(Color("#161b22"), GameConfig.COL_OUTLINE, 2, 5, 0, 0))
	_teammate_bar.add_theme_stylebox_override("fill", UiTheme.make_box(GameConfig.COL_P2_CAP_HI, GameConfig.COL_OUTLINE, 2, 5, 0, 0))
	tvbox.add_child(_teammate_bar)

	var spacer_l: Control = Control.new()
	spacer_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	spacer_l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top_bar.add_child(spacer_l)

	# 2. Center Wave & Timer Crest
	var wave_panel: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(wave_panel, Color(0.14, 0.12, 0.17, 0.92), GameConfig.COL_OUTLINE, 3, 14, 18, 6)
	_top_bar.add_child(wave_panel)

	var wvbox: VBoxContainer = VBoxContainer.new()
	wvbox.add_theme_constant_override("separation", 0)
	wave_panel.add_child(wvbox)
	_wave_label = UiTheme.make_label("Wave 1", 16, GameConfig.COL_AMBER_BRIGHT)
	wvbox.add_child(_wave_label)
	_timer_label = UiTheme.make_label("0:28", 24, GameConfig.COL_WARM_BONE)
	wvbox.add_child(_timer_label)

	var spacer_r: Control = Control.new()
	spacer_r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	spacer_r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top_bar.add_child(spacer_r)

	# 3. Right Counters (Shards + Kills + FPS + Pause)
	var counters_panel: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(counters_panel, Color(0.14, 0.12, 0.17, 0.90), GameConfig.COL_OUTLINE, 3, 12, 12, 8)
	_top_bar.add_child(counters_panel)

	var chbox: HBoxContainer = HBoxContainer.new()
	chbox.add_theme_constant_override("separation", 12)
	counters_panel.add_child(chbox)

	var sh_icon: TextureRect = TextureRect.new()
	sh_icon.texture = UiTheme.load_tex("res://assets/icons/shard.svg")
	sh_icon.custom_minimum_size = Vector2(22.0, 22.0)
	sh_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	sh_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	chbox.add_child(sh_icon)
	_shards_label = UiTheme.make_label("0", 19, GameConfig.COL_AMBER_BRIGHT)
	chbox.add_child(_shards_label)

	var sk_icon: TextureRect = TextureRect.new()
	sk_icon.texture = UiTheme.load_tex("res://assets/icons/skull.svg")
	sk_icon.custom_minimum_size = Vector2(22.0, 22.0)
	sk_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	sk_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	chbox.add_child(sk_icon)
	_kills_label = UiTheme.make_label("0", 19, GameConfig.COL_WARM_BONE)
	chbox.add_child(_kills_label)

	_fps_label = UiTheme.make_label("60 FPS", 14, GameConfig.COL_STAT_POS)
	_fps_label.visible = false
	chbox.add_child(_fps_label)

	_pause_btn = Button.new()
	_pause_btn.icon = UiTheme.load_tex("res://assets/icons/pause.svg")
	_pause_btn.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_pause_btn.expand_icon = true
	_pause_btn.custom_minimum_size = Vector2(46.0, 46.0)
	UiTheme.style_button(_pause_btn, Color("#2e2738"), Color("#433a52"), GameConfig.COL_OUTLINE, 18)
	_pause_btn.pressed.connect(func() -> void: pause_requested.emit())
	_top_bar.add_child(_pause_btn)

	# Safe 24px-margined top center stack for Perfect Dodge Combo & Biome/Event Toasts
	var alert_margin: MarginContainer = MarginContainer.new()
	alert_margin.add_theme_constant_override("margin_left", 24)
	alert_margin.add_theme_constant_override("margin_right", 24)
	alert_margin.add_theme_constant_override("margin_top", 88)
	alert_margin.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(alert_margin)
	UiTheme.set_top_wide(alert_margin)

	var alert_stack: VBoxContainer = VBoxContainer.new()
	alert_stack.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	alert_stack.add_theme_constant_override("separation", 8)
	alert_stack.mouse_filter = Control.MOUSE_FILTER_IGNORE
	alert_margin.add_child(alert_stack)

	_combo_panel = PanelContainer.new()
	UiTheme.style_panel(_combo_panel, Color(0.10, 0.25, 0.34, 0.92), GameConfig.COL_SHIELD_BLUE, 3, 10, 16, 4)
	_combo_panel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_combo_panel.visible = false
	_combo_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	alert_stack.add_child(_combo_panel)
	_combo_label = UiTheme.make_label("", 17, GameConfig.COL_SHIELD_BLUE)
	_combo_panel.add_child(_combo_label)

	_toast_panel = PanelContainer.new()
	UiTheme.style_panel(_toast_panel, Color(0.18, 0.14, 0.22, 0.94), GameConfig.COL_AMBER_GOLD, 3, 12, 20, 6)
	_toast_panel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_toast_panel.visible = false
	_toast_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	alert_stack.add_child(_toast_panel)
	_toast_label = UiTheme.make_label("", 18, GameConfig.COL_AMBER_BRIGHT)
	_toast_panel.add_child(_toast_label)


func _on_lang_changed(_lang: String) -> void:
	UiTheme.set_full_rect(self)
	Localization.apply_layout_direction(self)


func show_toast(text: String, accent: Color = GameConfig.COL_AMBER_GOLD, duration: float = 2.6) -> void:
	_toast_label.text = text
	_toast_label.add_theme_color_override("font_color", accent)
	UiTheme.style_panel(_toast_panel, Color(0.16, 0.13, 0.20, 0.95), accent, 3, 12, 18, 6)
	_toast_panel.visible = true
	_toast_timer = duration


func trigger_damage_vignette() -> void:
	_damage_vignette_alpha = 0.55
	queue_redraw()


func update_hud(dt: float, local_player: PlayerActor, teammate: PlayerActor, wave_num: int, is_challenge: bool, time_rem: float, kills: int, camera: Camera2D) -> void:
	if _toast_timer > 0.0:
		_toast_timer -= dt
		if _toast_timer <= 0.0:
			_toast_panel.visible = false

	if _damage_vignette_alpha > 0.005:
		_damage_vignette_alpha = maxf(0.0, _damage_vignette_alpha - dt * 1.45)

	if is_instance_valid(local_player):
		_hp_bar.max_value = float(maxi(1, local_player.max_hp))
		_hp_bar.value = float(local_player.hp)
		_hp_label.text = "%d/%d" % [local_player.hp, local_player.max_hp]
		_xp_bar.max_value = float(maxi(1, local_player.xp_to_next))
		_xp_bar.value = float(local_player.xp)
		_lvl_label.text = Localization.tr_fmt("hud_level_fmt", [local_player.level])
		_shards_label.text = str(local_player.shards)

		if local_player.perfect_dodge_combo > 0:
			_combo_panel.visible = true
			_combo_label.text = Localization.tr_fmt("hud_dodge_combo_fmt", [local_player.perfect_dodge_combo])
		else:
			_combo_panel.visible = false

		_powerup_badges.clear()
		if local_player.has_shield():
			_powerup_badges.append({
				"kind": "shield",
				"ratio": clampf(local_player.shield_timer / GameConfig.POWERUP_SHIELD_DURATION, 0.0, 1.0),
				"secs": local_player.shield_timer,
				"charges": local_player.shield_hits,
			})
		if local_player.is_stealthed():
			_powerup_badges.append({
				"kind": "stealth",
				"ratio": clampf(local_player.stealth_timer / GameConfig.POWERUP_STEALTH_DURATION, 0.0, 1.0),
				"secs": local_player.stealth_timer,
				"charges": 0,
			})
		if local_player.clone_timer > 0.0:
			_powerup_badges.append({
				"kind": "clone",
				"ratio": clampf(local_player.clone_timer / GameConfig.POWERUP_CLONE_DURATION, 0.0, 1.0),
				"secs": local_player.clone_timer,
				"charges": 0,
			})
		if local_player.bomb_fx_timer > 0.0:
			_powerup_badges.append({
				"kind": "mega_bomb",
				"ratio": clampf(local_player.bomb_fx_timer / 2.2, 0.0, 1.0),
				"secs": local_player.bomb_fx_timer,
				"charges": 0,
			})

	_wave_label.text = Localization.tr_fmt("hud_challenge_fmt" if is_challenge else "hud_wave_fmt", [wave_num])
	_wave_label.add_theme_color_override("font_color", GameConfig.COL_FUNGAL_CRIMSON_HI if is_challenge else GameConfig.COL_AMBER_BRIGHT)
	var secs: int = maxi(0, int(ceilf(time_rem)))
	_timer_label.text = "%d:%02d" % [int(secs / 60), secs % 60]
	_kills_label.text = str(kills)

	var show_fps: bool = bool(SaveManager.settings.get("show_fps", false))
	_fps_label.visible = show_fps
	if show_fps:
		_fps_label.text = "%d FPS" % int(Engine.get_frames_per_second())

	# Co-op Teammate HP & Off-screen Edge Arrow
	if is_instance_valid(teammate):
		_teammate_panel.visible = true
		_teammate_bar.max_value = float(maxi(1, teammate.max_hp))
		_teammate_bar.value = float(teammate.hp)
		if teammate.downed:
			_teammate_label.text = Localization.tr_key("hud_reviving") if teammate.revive_progress > 0.02 else Localization.tr_key("hud_downed")
			_teammate_label.add_theme_color_override("font_color", GameConfig.COL_SPAWN_RED)
		else:
			_teammate_label.text = "%s (%d/%d)" % [Localization.tr_key("hud_teammate"), teammate.hp, teammate.max_hp]
			_teammate_label.add_theme_color_override("font_color", GameConfig.COL_P2_CAP_HI)

		_teammate_arrow_active = false
		if camera != null:
			var vp: Vector2 = get_viewport_rect().size
			var scr: Vector2 = get_viewport().get_canvas_transform() * teammate.global_position
			var pad: float = 42.0
			if scr.x < 16.0 or scr.x > vp.x - 16.0 or scr.y < 16.0 or scr.y > vp.y - 16.0:
				_teammate_arrow_active = true
				var center: Vector2 = vp * 0.5
				var dir: Vector2 = (scr - center).normalized()
				_teammate_arrow_angle = dir.angle()
				_teammate_arrow_pos = Vector2(
					clampf(scr.x, pad, vp.x - pad),
					clampf(scr.y, pad + 68.0, vp.y - pad)
				)
	else:
		_teammate_panel.visible = false
		_teammate_arrow_active = false

	queue_redraw()


func _draw() -> void:
	var vp: Vector2 = get_viewport_rect().size

	# 1. Subtle edge red hurt flash vignette
	if _damage_vignette_alpha > 0.005:
		var c: Color = Color(0.75, 0.14, 0.22, _damage_vignette_alpha)
		var border: float = 28.0
		draw_rect(Rect2(0, 0, vp.x, border), c, true)
		draw_rect(Rect2(0, vp.y - border, vp.x, border), c, true)
		draw_rect(Rect2(0, 0, border, vp.y), c, true)
		draw_rect(Rect2(vp.x - border, 0, border, vp.y), c, true)

	# 2. Active Power-Up Ability Icons + Radial Countdown Rings + Time Pill (all 4 abilities!)
	var base_x: float = (vp.x - 54.0) if Localization.is_rtl() else 54.0
	var step_x: float = -66.0 if Localization.is_rtl() else 66.0
	var y_pos: float = 114.0
	var font_ex: Font = UiTheme.get_font_extra()
	for i in range(_powerup_badges.size()):
		var b: Dictionary = _powerup_badges[i]
		var kind: String = str(b["kind"])
		var ratio: float = float(b["ratio"])
		var rem_sec: float = maxf(0.0, float(b.get("secs", 0.0)))
		var col: Color = GameConfig.COL_CLONE_CYAN
		if kind == "shield":
			col = GameConfig.COL_SHIELD_BLUE
		elif kind == "stealth":
			col = GameConfig.COL_STEALTH_PURPLE
		elif kind == "mega_bomb":
			col = Color("#ff8a36")

		var cpos: Vector2 = Vector2(base_x + float(i) * step_x, y_pos)
		draw_circle(cpos, 26.0, GameConfig.COL_OUTLINE)
		draw_circle(cpos, 22.0, Color("#241e2c"))
		draw_arc(cpos, 21.0, 0.0, TAU, 32, Color("#15111b"), 4.2, true)
		draw_arc(cpos, 21.0, -PI * 0.5, -PI * 0.5 + TAU * ratio, 32, col, 4.2, true)

		var tex: Texture2D = _pu_icons.get(kind, null)
		if tex != null:
			draw_texture_rect(tex, Rect2(cpos - Vector2(13.0, 13.0), Vector2(26.0, 26.0)), false)

		# Small crisp countdown tag below the ring so Battle Clone / Stealth / Shield timers are unmistakable
		var tag_rect: Rect2 = Rect2(cpos.x - 22.0, cpos.y + 22.0, 44.0, 18.0)
		draw_rect(tag_rect.grow(1.5), GameConfig.COL_OUTLINE, true)
		draw_rect(tag_rect, Color("#1c1724"), true)
		var sec_txt: String = "%.1fs" % rem_sec if rem_sec < 10.0 else "%ds" % int(ceilf(rem_sec))
		draw_string(font_ex, Vector2(tag_rect.position.x, tag_rect.position.y + 13.5), sec_txt, HORIZONTAL_ALIGNMENT_CENTER, tag_rect.size.x, 12, col)

		var charges: int = int(b["charges"])
		if charges > 0:
			draw_circle(cpos + Vector2(16.0, -16.0), 10.0, GameConfig.COL_OUTLINE)
			draw_circle(cpos + Vector2(16.0, -16.0), 8.0, col)
			draw_string(font_ex, cpos + Vector2(11.5, -11.5), str(charges), HORIZONTAL_ALIGNMENT_LEFT, -1, 13, GameConfig.COL_OUTLINE)

	# 3. Co-op Off-screen Teammate Edge Direction Arrow
	if _teammate_arrow_active:
		var a: float = _teammate_arrow_angle
		var tip: Vector2 = _teammate_arrow_pos + Vector2.from_angle(a) * 18.0
		var left: Vector2 = _teammate_arrow_pos + Vector2.from_angle(a + 2.35) * 14.0
		var right: Vector2 = _teammate_arrow_pos + Vector2.from_angle(a - 2.35) * 14.0
		var tri: PackedVector2Array = PackedVector2Array([tip, left, right])
		draw_colored_polygon(tri, GameConfig.COL_P2_CAP_HI)
		var ctri: PackedVector2Array = tri.duplicate()
		ctri.append(tri[0])
		draw_polyline(ctri, GameConfig.COL_OUTLINE, 3.4, true)
