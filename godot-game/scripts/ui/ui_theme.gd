class_name UiTheme
extends RefCounted

static var _slider_grabber_tex: Texture2D = null
static var _slider_grabber_hi_tex: Texture2D = null


static func get_font_bold() -> Font:
	return load("res://assets/fonts/Tajawal-Bold.ttf") as Font


static func get_font_extra() -> Font:
	return load("res://assets/fonts/Tajawal-ExtraBold.ttf") as Font


static func load_tex(path: String) -> Texture2D:
	if path == "" or not ResourceLoader.exists(path):
		return null
	return load(path) as Texture2D


static func set_full_rect(ctrl: Control) -> void:
	if ctrl == null:
		return
	ctrl.anchor_left = 0.0
	ctrl.anchor_top = 0.0
	ctrl.anchor_right = 1.0
	ctrl.anchor_bottom = 1.0
	ctrl.offset_left = 0.0
	ctrl.offset_top = 0.0
	ctrl.offset_right = 0.0
	ctrl.offset_bottom = 0.0
	ctrl.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


static func set_top_wide(ctrl: Control) -> void:
	if ctrl == null:
		return
	ctrl.anchor_left = 0.0
	ctrl.anchor_top = 0.0
	ctrl.anchor_right = 1.0
	ctrl.anchor_bottom = 0.0
	ctrl.offset_left = 0.0
	ctrl.offset_top = 0.0
	ctrl.offset_right = 0.0
	ctrl.offset_bottom = 0.0
	ctrl.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)


static func align_start() -> HorizontalAlignment:
	# Godot 4 automatically mirrors HORIZONTAL_ALIGNMENT_LEFT to visual-right under LAYOUT_DIRECTION_RTL.
	return HORIZONTAL_ALIGNMENT_LEFT


static func make_box(bg: Color, border: Color = GameConfig.COL_OUTLINE, border_w: int = 3, radius: int = 12, pad_x: int = 14, pad_y: int = 10) -> StyleBoxFlat:
	var sb: StyleBoxFlat = StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.border_width_left = border_w
	sb.border_width_right = border_w
	sb.border_width_top = border_w
	sb.border_width_bottom = border_w
	sb.corner_radius_top_left = radius
	sb.corner_radius_top_right = radius
	sb.corner_radius_bottom_left = radius
	sb.corner_radius_bottom_right = radius
	sb.content_margin_left = float(pad_x)
	sb.content_margin_right = float(pad_x)
	sb.content_margin_top = float(pad_y)
	sb.content_margin_bottom = float(pad_y)
	return sb


static func style_button(btn: Button, bg: Color, hover_bg: Color, border: Color = GameConfig.COL_OUTLINE, font_size: int = 20, text_col: Color = GameConfig.COL_WARM_BONE) -> void:
	btn.add_theme_font_override("font", get_font_extra())
	btn.add_theme_font_size_override("font_size", font_size)
	btn.add_theme_color_override("font_color", text_col)
	btn.add_theme_color_override("font_hover_color", Color.WHITE)
	btn.add_theme_color_override("font_pressed_color", text_col)
	btn.add_theme_color_override("font_disabled_color", Color("#877d85"))
	btn.add_theme_color_override("font_outline_color", GameConfig.COL_OUTLINE)
	btn.add_theme_constant_override("outline_size", 4)
	btn.add_theme_stylebox_override("normal", make_box(bg, border, 3, 12, 16, 10))
	btn.add_theme_stylebox_override("hover", make_box(hover_bg, border, 3, 12, 16, 10))
	btn.add_theme_stylebox_override("pressed", make_box(bg.darkened(0.18), border, 3, 12, 16, 10))
	btn.add_theme_stylebox_override("disabled", make_box(Color("#2a2430"), border, 3, 12, 16, 10))
	btn.add_theme_stylebox_override("focus", make_box(hover_bg, GameConfig.COL_WARM_BONE, 3, 12, 16, 10))
	btn.focus_mode = Control.FOCUS_ALL


static func make_label(text: String, font_size: int = 20, color: Color = GameConfig.COL_WARM_BONE, align: HorizontalAlignment = HORIZONTAL_ALIGNMENT_CENTER, extra_bold: bool = true) -> Label:
	var lbl: Label = Label.new()
	lbl.text = text
	lbl.horizontal_alignment = align
	lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	lbl.add_theme_font_override("font", get_font_extra() if extra_bold else get_font_bold())
	lbl.add_theme_font_size_override("font_size", font_size)
	lbl.add_theme_color_override("font_color", color)
	lbl.add_theme_color_override("font_outline_color", GameConfig.COL_OUTLINE)
	lbl.add_theme_constant_override("outline_size", 4)
	return lbl


static func style_panel(panel: PanelContainer, bg: Color = GameConfig.COL_PANEL_BG, border: Color = GameConfig.COL_OUTLINE, border_w: int = 3, radius: int = 16, pad_x: int = 18, pad_y: int = 14) -> void:
	panel.add_theme_stylebox_override("panel", make_box(bg, border, border_w, radius, pad_x, pad_y))


static func _build_slider_knob(fill: Color) -> Texture2D:
	var img: Image = Image.create(24, 24, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	var center: Vector2 = Vector2(11.5, 11.5)
	for y in range(24):
		for x in range(24):
			var d: float = Vector2(float(x), float(y)).distance_to(center)
			if d <= 7.8:
				img.set_pixel(x, y, fill)
			elif d <= 11.0:
				img.set_pixel(x, y, GameConfig.COL_OUTLINE)
	return ImageTexture.create_from_image(img)


static func style_hslider(slider: HSlider, min_width: float = 250.0) -> void:
	if _slider_grabber_tex == null:
		_slider_grabber_tex = _build_slider_knob(GameConfig.COL_AMBER_GOLD)
	if _slider_grabber_hi_tex == null:
		_slider_grabber_hi_tex = _build_slider_knob(GameConfig.COL_AMBER_BRIGHT)

	slider.custom_minimum_size = Vector2(min_width, 28.0)
	slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	slider.size_flags_vertical = Control.SIZE_SHRINK_CENTER

	var track: StyleBoxFlat = make_box(Color("#191420"), GameConfig.COL_OUTLINE, 2, 6, 0, 6)
	var fill_box: StyleBoxFlat = make_box(GameConfig.COL_AMBER_GOLD, GameConfig.COL_OUTLINE, 2, 6, 0, 6)
	var fill_hi: StyleBoxFlat = make_box(GameConfig.COL_AMBER_BRIGHT, GameConfig.COL_OUTLINE, 2, 6, 0, 6)
	slider.add_theme_stylebox_override("slider", track)
	slider.add_theme_stylebox_override("grabber_area", fill_box)
	slider.add_theme_stylebox_override("grabber_area_highlight", fill_hi)
	slider.add_theme_icon_override("grabber", _slider_grabber_tex)
	slider.add_theme_icon_override("grabber_highlight", _slider_grabber_hi_tex)
	slider.add_theme_icon_override("grabber_disabled", _slider_grabber_tex)
