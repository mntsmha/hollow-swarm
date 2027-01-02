class_name MenuScreens
extends Control

signal start_solo_requested(hero_id: String, weapon_id: String, danger_level: int)
signal start_coop_host_requested(danger_level: int)
signal settings_closed

var _main_menu: Control
var _loadout_screen: Control
var _meta_screen: Control
var _challenges_screen: Control
var _settings_screen: Control
var _coop_screen: Control

var _selected_hero: String = "classic"
var _selected_weapon: String = "spine_shooter"
var _selected_danger: int = 1
var _settings_return_target: String = "main" # "main" or "pause"

# Live refs for Co-op room updates
var _coop_status_lbl: Label = null
var _coop_code_lbl: Label = null
var _coop_rooms_box: VBoxContainer = null
var _coop_start_btn: Button = null
var _coop_ip_input: LineEdit = null


func _ready() -> void:
	UiTheme.set_full_rect(self)
	_selected_hero = str(SaveManager.meta.get("selected_hero", "classic"))
	_selected_weapon = str(SaveManager.meta.get("selected_weapon", "spine_shooter"))
	_selected_danger = int(SaveManager.meta.get("selected_danger", 1))

	Localization.language_changed.connect(_rebuild_all)
	NetworkManager.status_changed.connect(_on_net_status_changed)
	NetworkManager.rooms_discovered_changed.connect(_on_rooms_discovered)

	_rebuild_all(Localization.current_lang)
	show_main_menu()


func _attach_screen(screen: Control) -> Control:
	add_child(screen)
	UiTheme.set_full_rect(screen)
	Localization.apply_layout_direction(screen)
	return screen


func _rebuild_all(_lang: String) -> void:
	var was_vis: String = _get_visible_name()
	for ch in get_children():
		ch.queue_free()
	UiTheme.set_full_rect(self)
	Localization.apply_layout_direction(self)

	_main_menu = _attach_screen(_build_main_menu())
	_loadout_screen = _attach_screen(_build_loadout_screen())
	_meta_screen = _attach_screen(_build_meta_screen())
	_challenges_screen = _attach_screen(_build_challenges_screen())
	_settings_screen = _attach_screen(_build_settings_screen())
	_coop_screen = _attach_screen(_build_coop_screen())

	if was_vis == "loadout": show_loadout()
	elif was_vis == "meta": show_meta_upgrades()
	elif was_vis == "challenges": show_challenges()
	elif was_vis == "settings": show_settings(_settings_return_target)
	elif was_vis == "coop": show_coop_lobby()
	elif was_vis == "none": hide_all()
	else: show_main_menu()


func _get_visible_name() -> String:
	if is_instance_valid(_main_menu) and _main_menu.visible: return "main"
	if is_instance_valid(_loadout_screen) and _loadout_screen.visible: return "loadout"
	if is_instance_valid(_meta_screen) and _meta_screen.visible: return "meta"
	if is_instance_valid(_challenges_screen) and _challenges_screen.visible: return "challenges"
	if is_instance_valid(_settings_screen) and _settings_screen.visible: return "settings"
	if is_instance_valid(_coop_screen) and _coop_screen.visible: return "coop"
	return "none"


func hide_all() -> void:
	for sc in [_main_menu, _loadout_screen, _meta_screen, _challenges_screen, _settings_screen, _coop_screen]:
		if is_instance_valid(sc):
			sc.visible = false
	visible = false


func show_main_menu() -> void:
	visible = true
	UiTheme.set_full_rect(self)
	_hide_screens_only()
	_main_menu.visible = true


func show_loadout() -> void:
	visible = true
	UiTheme.set_full_rect(self)
	_rebuild_single("loadout")
	_hide_screens_only()
	_loadout_screen.visible = true


func show_meta_upgrades() -> void:
	visible = true
	UiTheme.set_full_rect(self)
	_rebuild_single("meta")
	_hide_screens_only()
	_meta_screen.visible = true


func show_challenges() -> void:
	visible = true
	UiTheme.set_full_rect(self)
	_rebuild_single("challenges")
	_hide_screens_only()
	_challenges_screen.visible = true


func show_settings(return_to: String = "main") -> void:
	_settings_return_target = return_to
	visible = true
	UiTheme.set_full_rect(self)
	_rebuild_single("settings")
	_hide_screens_only()
	_settings_screen.visible = true


func show_coop_lobby() -> void:
	visible = true
	UiTheme.set_full_rect(self)
	_rebuild_single("coop")
	_hide_screens_only()
	_coop_screen.visible = true
	NetworkManager.start_lan_scan()


func _hide_screens_only() -> void:
	for sc in [_main_menu, _loadout_screen, _meta_screen, _challenges_screen, _settings_screen, _coop_screen]:
		if is_instance_valid(sc):
			sc.visible = false


func _rebuild_single(which: String) -> void:
	if which == "loadout" and is_instance_valid(_loadout_screen):
		_loadout_screen.queue_free()
		_loadout_screen = _attach_screen(_build_loadout_screen())
	elif which == "meta" and is_instance_valid(_meta_screen):
		_meta_screen.queue_free()
		_meta_screen = _attach_screen(_build_meta_screen())
	elif which == "challenges" and is_instance_valid(_challenges_screen):
		_challenges_screen.queue_free()
		_challenges_screen = _attach_screen(_build_challenges_screen())
	elif which == "settings" and is_instance_valid(_settings_screen):
		_settings_screen.queue_free()
		_settings_screen = _attach_screen(_build_settings_screen())
	elif which == "coop" and is_instance_valid(_coop_screen):
		_coop_screen.queue_free()
		_coop_screen = _attach_screen(_build_coop_screen())


# ==============================================================================
# 1. LIVE MAIN MENU (NO Best Wave anywhere! Mushroom house emblem + 5 buttons)
# ==============================================================================
func _build_main_menu() -> Control:
	var root: CenterContainer = CenterContainer.new()
	UiTheme.set_full_rect(root)
	Localization.apply_layout_direction(root)

	var panel: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(panel, Color(0.12, 0.10, 0.15, 0.88), GameConfig.COL_OUTLINE, 4, 22, 34, 22)
	panel.custom_minimum_size = Vector2(540.0, 0.0)
	root.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 12)
	vbox.alignment = BoxContainer.ALIGNMENT_CENTER
	panel.add_child(vbox)

	# Mushroom House Emblem (menu_emblem.png)
	var emblem: TextureRect = TextureRect.new()
	emblem.texture = UiTheme.load_tex("res://assets/sprites/menu_emblem.png")
	emblem.custom_minimum_size = Vector2(142.0, 142.0)
	emblem.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	emblem.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	emblem.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	vbox.add_child(emblem)

	var sub_lbl: Label = UiTheme.make_label(Localization.tr_key("game_subtitle"), 16, GameConfig.COL_AMBER_BRIGHT)
	vbox.add_child(sub_lbl)

	var title_lbl: Label = UiTheme.make_label(Localization.tr_key("game_title"), 44, GameConfig.COL_WARM_BONE)
	vbox.add_child(title_lbl)

	# Primary Play CTA
	var play_btn: Button = _make_icon_btn(Localization.tr_key("menu_play"), "res://assets/icons/play.svg", GameConfig.COL_FUNGAL_CRIMSON, GameConfig.COL_FUNGAL_CRIMSON_HI, 24)
	play_btn.custom_minimum_size = Vector2(360.0, 56.0)
	play_btn.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	play_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		show_loadout()
	)
	vbox.add_child(play_btn)

	# 2x2 Secondary Grid: Co-op, Permanent Upgrades, Challenges, Settings
	var grid: GridContainer = GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 10)
	grid.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	vbox.add_child(grid)

	var coop_btn: Button = _make_icon_btn(Localization.tr_key("menu_coop"), "res://assets/icons/coop.svg", Color("#1c5e70"), Color("#267e96"), 19)
	coop_btn.custom_minimum_size = Vector2(215.0, 48.0)
	coop_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		show_coop_lobby()
	)
	grid.add_child(coop_btn)

	var up_btn: Button = _make_icon_btn(Localization.tr_key("menu_upgrades"), "res://assets/icons/upgrades.svg", Color("#5e431a"), Color("#805b24"), 19)
	up_btn.custom_minimum_size = Vector2(215.0, 48.0)
	up_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		show_meta_upgrades()
	)
	grid.add_child(up_btn)

	var ch_btn: Button = _make_icon_btn(Localization.tr_key("menu_challenges"), "res://assets/icons/challenges.svg", Color("#47355e"), Color("#5d467a"), 19)
	ch_btn.custom_minimum_size = Vector2(215.0, 48.0)
	ch_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		show_challenges()
	)
	grid.add_child(ch_btn)

	var set_btn: Button = _make_icon_btn(Localization.tr_key("menu_settings"), "res://assets/icons/settings.svg", Color("#322b3b"), Color("#453b52"), 19)
	set_btn.custom_minimum_size = Vector2(215.0, 48.0)
	set_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		show_settings("main")
	)
	grid.add_child(set_btn)

	return root


# ==============================================================================
# 2. LOADOUT SCREEN (3 Heroes + 3 Starter Weapons + Danger Levels 1..5)
# ==============================================================================
func _build_loadout_screen() -> Control:
	var bg: ColorRect = _make_backdrop()
	var margin: MarginContainer = _make_screen_margin(bg)
	var panel: PanelContainer = PanelContainer.new()
	panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_OUTLINE, 4, 18, 24, 16)
	margin.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_theme_constant_override("separation", 10)
	panel.add_child(vbox)

	# Header
	var header: HBoxContainer = HBoxContainer.new()
	vbox.add_child(header)
	header.add_child(UiTheme.make_label(Localization.tr_key("loadout_title"), 28, GameConfig.COL_WARM_BONE, UiTheme.align_start()))
	var sp: Control = Control.new()
	sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(sp)
	header.add_child(_make_spores_pill())

	var scroll: ScrollContainer = ScrollContainer.new()
	scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.custom_minimum_size = Vector2(0.0, 420.0)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	vbox.add_child(scroll)

	var body: VBoxContainer = VBoxContainer.new()
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 10)
	scroll.add_child(body)

	# Heroes Row
	body.add_child(UiTheme.make_label(Localization.tr_key("loadout_choose_hero"), 19, GameConfig.COL_AMBER_BRIGHT, UiTheme.align_start()))
	var hero_row: HBoxContainer = HBoxContainer.new()
	hero_row.add_theme_constant_override("separation", 12)
	body.add_child(hero_row)

	var unlocked_heroes: Array = SaveManager.meta["unlocked_heroes"]
	for h_id in GameData.HERO_IDS:
		var h_def: Dictionary = GameData.HEROES[h_id]
		var is_unlocked: bool = unlocked_heroes.has(h_id)
		var is_sel: bool = (_selected_hero == h_id) and is_unlocked
		var card: PanelContainer = PanelContainer.new()
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		UiTheme.style_panel(card, Color("#33293e") if is_sel else GameConfig.COL_PANEL_INNER, GameConfig.COL_AMBER_GOLD if is_sel else GameConfig.COL_OUTLINE, 3, 14, 12, 10)
		hero_row.add_child(card)

		var cv: VBoxContainer = VBoxContainer.new()
		cv.add_theme_constant_override("separation", 6)
		card.add_child(cv)

		var portrait: TextureRect = TextureRect.new()
		portrait.texture = UiTheme.load_tex(str(h_def["portrait"]))
		portrait.custom_minimum_size = Vector2(72.0, 72.0)
		portrait.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		portrait.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		portrait.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		cv.add_child(portrait)

		cv.add_child(UiTheme.make_label(Localization.tr_key("hero_%s_name" % h_id), 17, GameConfig.COL_WARM_BONE))
		var d_lbl: Label = UiTheme.make_label(Localization.tr_key("hero_%s_desc" % h_id), 13, GameConfig.COL_MUTED_BONE, HORIZONTAL_ALIGNMENT_CENTER, false)
		d_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		cv.add_child(d_lbl)

		var h_btn: Button = Button.new()
		if is_unlocked:
			h_btn.text = Localization.tr_key("loadout_selected") if is_sel else Localization.tr_key("loadout_select")
			UiTheme.style_button(h_btn, GameConfig.COL_AMBER_GOLD if is_sel else Color("#3c3347"), Color("#4d425c"), GameConfig.COL_OUTLINE, 16)
			var cap_id: String = h_id
			h_btn.pressed.connect(func() -> void:
				AudioManager.play_sfx("ui_click")
				_selected_hero = cap_id
				SaveManager.meta["selected_hero"] = cap_id
				SaveManager.save_data()
				show_loadout()
			)
		else:
			var cost: int = int(h_def["unlock_cost"])
			var can_buy: bool = int(SaveManager.meta["golden_spores"]) >= cost
			h_btn.text = Localization.tr_fmt("loadout_unlock_fmt", [cost])
			h_btn.disabled = not can_buy
			UiTheme.style_button(h_btn, Color("#5e431a"), Color("#7a5822"), GameConfig.COL_OUTLINE, 16)
			var cap_id: String = h_id
			h_btn.pressed.connect(func() -> void:
				if SaveManager.unlock_hero(cap_id):
					AudioManager.play_sfx("ui_buy")
					_selected_hero = cap_id
					show_loadout()
			)
		cv.add_child(h_btn)

	# Starter Weapons Row
	body.add_child(UiTheme.make_label(Localization.tr_key("loadout_choose_weapon"), 19, GameConfig.COL_AMBER_BRIGHT, UiTheme.align_start()))
	var weap_row: HBoxContainer = HBoxContainer.new()
	weap_row.add_theme_constant_override("separation", 12)
	body.add_child(weap_row)

	for w_id in GameData.STARTER_WEAPONS:
		var w_def: Dictionary = GameData.WEAPONS[w_id]
		var is_sel: bool = (_selected_weapon == w_id)
		var card: PanelContainer = PanelContainer.new()
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		UiTheme.style_panel(card, Color("#33293e") if is_sel else GameConfig.COL_PANEL_INNER, GameConfig.COL_AMBER_GOLD if is_sel else GameConfig.COL_OUTLINE, 3, 14, 12, 8)
		weap_row.add_child(card)

		var wh: HBoxContainer = HBoxContainer.new()
		wh.add_theme_constant_override("separation", 10)
		card.add_child(wh)

		var spr: TextureRect = TextureRect.new()
		spr.texture = UiTheme.load_tex(str(w_def["sprite"]))
		spr.custom_minimum_size = Vector2(54.0, 54.0)
		spr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		spr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		wh.add_child(spr)

		var wv: VBoxContainer = VBoxContainer.new()
		wv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		wh.add_child(wv)
		wv.add_child(UiTheme.make_label(Localization.tr_key("weapon_%s" % w_id), 17, GameConfig.COL_WARM_BONE, UiTheme.align_start()))
		var w_btn: Button = Button.new()
		w_btn.text = Localization.tr_key("loadout_selected") if is_sel else Localization.tr_key("loadout_select")
		UiTheme.style_button(w_btn, GameConfig.COL_AMBER_GOLD if is_sel else Color("#3c3347"), Color("#4d425c"), GameConfig.COL_OUTLINE, 15)
		var cap_w: String = w_id
		w_btn.pressed.connect(func() -> void:
			AudioManager.play_sfx("ui_click")
			_selected_weapon = cap_w
			SaveManager.meta["selected_weapon"] = cap_w
			SaveManager.save_data()
			show_loadout()
		)
		wv.add_child(w_btn)

	# Danger Level 1..5 Selector
	var max_danger: int = int(SaveManager.meta.get("max_unlocked_danger", 1))
	var d_cfg: Dictionary = GameConfig.get_danger_config(_selected_danger)
	var d_hdr: HBoxContainer = HBoxContainer.new()
	body.add_child(d_hdr)
	d_hdr.add_child(UiTheme.make_label(Localization.tr_key("loadout_choose_danger"), 19, GameConfig.COL_AMBER_BRIGHT, UiTheme.align_start()))
	var dsp: Control = Control.new()
	dsp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	d_hdr.add_child(dsp)
	d_hdr.add_child(UiTheme.make_label(Localization.tr_fmt("loadout_danger_bonus_fmt", [float(d_cfg["spore_mult"])]), 16, GameConfig.COL_STAT_POS))

	var d_row: HBoxContainer = HBoxContainer.new()
	d_row.add_theme_constant_override("separation", 10)
	body.add_child(d_row)
	for lvl in range(1, 6):
		var unlocked_d: bool = lvl <= max_danger
		var sel_d: bool = (_selected_danger == lvl)
		var db: Button = Button.new()
		db.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		db.text = Localization.tr_fmt("loadout_danger_fmt", [lvl])
		db.icon = UiTheme.load_tex("res://assets/icons/danger_flame.svg" if unlocked_d else "res://assets/icons/lock.svg")
		db.expand_icon = true
		db.custom_minimum_size = Vector2(0.0, 44.0)
		db.disabled = not unlocked_d
		UiTheme.style_button(db, GameConfig.COL_FUNGAL_CRIMSON if sel_d else Color("#2e2738"), Color("#453a54"), GameConfig.COL_AMBER_GOLD if sel_d else GameConfig.COL_OUTLINE, 16)
		var cap_l: int = lvl
		db.pressed.connect(func() -> void:
			AudioManager.play_sfx("ui_click")
			_selected_danger = cap_l
			SaveManager.meta["selected_danger"] = cap_l
			SaveManager.save_data()
			show_loadout()
		)
		d_row.add_child(db)

	# Footer Actions
	var footer: HBoxContainer = HBoxContainer.new()
	footer.add_theme_constant_override("separation", 14)
	vbox.add_child(footer)

	var back_btn: Button = Button.new()
	back_btn.text = Localization.tr_key("btn_back")
	back_btn.custom_minimum_size = Vector2(150.0, 48.0)
	UiTheme.style_button(back_btn, Color("#322b3b"), Color("#443a50"), GameConfig.COL_OUTLINE, 19)
	back_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		show_main_menu()
	)
	footer.add_child(back_btn)

	var start_btn: Button = _make_icon_btn(Localization.tr_key("loadout_start"), "res://assets/icons/play.svg", GameConfig.COL_FUNGAL_CRIMSON, GameConfig.COL_FUNGAL_CRIMSON_HI, 22)
	start_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	start_btn.custom_minimum_size = Vector2(0.0, 50.0)
	start_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		start_solo_requested.emit(_selected_hero, _selected_weapon, _selected_danger)
	)
	footer.add_child(start_btn)
	return bg


# ==============================================================================
# 3. PERMANENT UPGRADES SCREEN (Golden Spores)
# ==============================================================================
func _build_meta_screen() -> Control:
	var bg: ColorRect = _make_backdrop()
	var margin: MarginContainer = _make_screen_margin(bg)
	var panel: PanelContainer = PanelContainer.new()
	panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_OUTLINE, 4, 18, 22, 16)
	margin.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_theme_constant_override("separation", 12)
	panel.add_child(vbox)

	var header: HBoxContainer = HBoxContainer.new()
	vbox.add_child(header)
	header.add_child(UiTheme.make_label(Localization.tr_key("meta_title"), 28, GameConfig.COL_WARM_BONE, UiTheme.align_start()))
	var sp: Control = Control.new()
	sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(sp)
	header.add_child(_make_spores_pill())

	var grid: GridContainer = GridContainer.new()
	grid.columns = 3
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid.size_flags_vertical = Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	vbox.add_child(grid)

	var cur_spores: int = int(SaveManager.meta["golden_spores"])
	var ups: Dictionary = SaveManager.meta["upgrades"]
	for def in GameData.META_UPGRADES:
		var m_id: String = str(def["id"])
		var lvl: int = int(ups.get(m_id, 0))
		var max_l: int = int(def["max_level"])
		var cost: int = GameData.get_meta_next_cost(m_id, lvl)

		var card: PanelContainer = PanelContainer.new()
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		card.size_flags_vertical = Control.SIZE_EXPAND_FILL
		UiTheme.style_panel(card, GameConfig.COL_PANEL_INNER, GameConfig.COL_OUTLINE, 3, 14, 12, 10)
		grid.add_child(card)

		var cv: VBoxContainer = VBoxContainer.new()
		cv.add_theme_constant_override("separation", 6)
		card.add_child(cv)

		var top: HBoxContainer = HBoxContainer.new()
		top.add_theme_constant_override("separation", 8)
		cv.add_child(top)
		var ic: TextureRect = TextureRect.new()
		ic.texture = UiTheme.load_tex(str(def["icon"]))
		ic.custom_minimum_size = Vector2(36.0, 36.0)
		ic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		ic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		top.add_child(ic)
		top.add_child(UiTheme.make_label(Localization.tr_key("%s_name" % m_id), 17, GameConfig.COL_WARM_BONE, UiTheme.align_start()))

		var desc: Label = UiTheme.make_label(Localization.tr_key("%s_desc" % m_id), 13, GameConfig.COL_MUTED_BONE, UiTheme.align_start(), false)
		desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		cv.add_child(desc)
		cv.add_child(UiTheme.make_label(Localization.tr_fmt("meta_level_fmt", [lvl, max_l]), 15, GameConfig.COL_AMBER_BRIGHT, UiTheme.align_start()))

		var sp2: Control = Control.new()
		sp2.size_flags_vertical = Control.SIZE_EXPAND_FILL
		cv.add_child(sp2)

		var btn: Button = Button.new()
		if cost < 0:
			btn.text = Localization.tr_key("meta_maxed")
			btn.disabled = true
			UiTheme.style_button(btn, Color("#2f4a32"), Color("#2f4a32"), GameConfig.COL_OUTLINE, 16)
		else:
			btn.text = Localization.tr_fmt("meta_upgrade_btn" if cur_spores >= cost else "meta_need_fmt", [cost])
			btn.disabled = cur_spores < cost
			UiTheme.style_button(btn, Color("#6b4b1c"), Color("#8c6426"), GameConfig.COL_OUTLINE, 16)
			var cap_m: String = m_id
			btn.pressed.connect(func() -> void:
				if SaveManager.buy_meta_upgrade(cap_m):
					AudioManager.play_sfx("ui_buy")
					show_meta_upgrades()
			)
		cv.add_child(btn)

	var back_btn: Button = Button.new()
	back_btn.text = Localization.tr_key("btn_back")
	back_btn.custom_minimum_size = Vector2(160.0, 46.0)
	back_btn.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	UiTheme.style_button(back_btn, Color("#322b3b"), Color("#443a50"), GameConfig.COL_OUTLINE, 19)
	back_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		show_main_menu()
	)
	vbox.add_child(back_btn)
	return bg


# ==============================================================================
# 4. CHALLENGES SCREEN (10 Challenges, ZERO Boss references!)
# ==============================================================================
func _build_challenges_screen() -> Control:
	var bg: ColorRect = _make_backdrop()
	var margin: MarginContainer = _make_screen_margin(bg)
	var panel: PanelContainer = PanelContainer.new()
	panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_OUTLINE, 4, 18, 22, 16)
	margin.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_theme_constant_override("separation", 12)
	panel.add_child(vbox)

	var header: HBoxContainer = HBoxContainer.new()
	vbox.add_child(header)
	header.add_child(UiTheme.make_label(Localization.tr_key("challenges_title"), 28, GameConfig.COL_WARM_BONE, UiTheme.align_start()))
	var sp: Control = Control.new()
	sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(sp)
	header.add_child(_make_spores_pill())

	var scroll: ScrollContainer = ScrollContainer.new()
	scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.custom_minimum_size = Vector2(0.0, 440.0)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	vbox.add_child(scroll)

	var grid: GridContainer = GridContainer.new()
	grid.columns = 2
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid.size_flags_vertical = Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 10)
	scroll.add_child(grid)

	for ch in GameData.CHALLENGES:
		var cid: String = str(ch["id"])
		var target: int = int(ch["target"])
		var prog: int = mini(target, SaveManager.get_challenge_progress(cid))
		var done: bool = prog >= target
		var claimed: bool = SaveManager.is_challenge_claimed(cid)
		var spores: int = int(ch["reward_spores"])
		var relic_id: String = str(ch["unlock_relic"])

		var card: PanelContainer = PanelContainer.new()
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		card.custom_minimum_size = Vector2(0.0, 96.0)
		UiTheme.style_panel(card, Color("#29362d") if claimed else (Color("#3b3022") if done else GameConfig.COL_PANEL_INNER), GameConfig.COL_AMBER_GOLD if (done and not claimed) else GameConfig.COL_OUTLINE, 3, 12, 14, 10)
		grid.add_child(card)

		var ch_box: HBoxContainer = HBoxContainer.new()
		ch_box.add_theme_constant_override("separation", 10)
		card.add_child(ch_box)

		var info: VBoxContainer = VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		info.add_theme_constant_override("separation", 3)
		ch_box.add_child(info)
		info.add_child(UiTheme.make_label(Localization.tr_key("%s_name" % cid), 17, GameConfig.COL_WARM_BONE, UiTheme.align_start()))
		var desc: Label = UiTheme.make_label(Localization.tr_key("%s_desc" % cid), 13, GameConfig.COL_MUTED_BONE, UiTheme.align_start(), false)
		desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		info.add_child(desc)

		var rew_txt: String = Localization.tr_fmt("challenges_reward_spores_fmt", [spores]) if relic_id == "" else Localization.tr_fmt("challenges_reward_unlock_fmt", [Localization.tr_key("relic_%s_name" % relic_id), spores])
		info.add_child(UiTheme.make_label(rew_txt, 13, GameConfig.COL_AMBER_BRIGHT, UiTheme.align_start()))

		var act: VBoxContainer = VBoxContainer.new()
		act.alignment = BoxContainer.ALIGNMENT_CENTER
		act.custom_minimum_size = Vector2(130.0, 0.0)
		ch_box.add_child(act)
		act.add_child(UiTheme.make_label(Localization.tr_fmt("challenges_progress_fmt", [prog, target]), 14, GameConfig.COL_STAT_POS if done else GameConfig.COL_MUTED_BONE))

		var cbtn: Button = Button.new()
		if claimed:
			cbtn.text = Localization.tr_key("challenges_claimed")
			cbtn.disabled = true
			UiTheme.style_button(cbtn, Color("#2f4a32"), Color("#2f4a32"), GameConfig.COL_OUTLINE, 14)
		elif done:
			cbtn.text = Localization.tr_fmt("challenges_claim", [spores])
			UiTheme.style_button(cbtn, GameConfig.COL_AMBER_GOLD, Color("#e8a83c"), GameConfig.COL_OUTLINE, 14, GameConfig.COL_OUTLINE)
			var cap_c: String = cid
			cbtn.pressed.connect(func() -> void:
				if SaveManager.claim_challenge(cap_c):
					AudioManager.play_sfx("ui_buy")
					show_challenges()
			)
		else:
			cbtn.text = Localization.tr_fmt("challenges_progress_fmt", [prog, target])
			cbtn.disabled = true
			UiTheme.style_button(cbtn, Color("#2a2430"), Color("#2a2430"), GameConfig.COL_OUTLINE, 14)
		act.add_child(cbtn)

	var back_btn: Button = Button.new()
	back_btn.text = Localization.tr_key("btn_back")
	back_btn.custom_minimum_size = Vector2(160.0, 46.0)
	back_btn.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	UiTheme.style_button(back_btn, Color("#322b3b"), Color("#443a50"), GameConfig.COL_OUTLINE, 19)
	back_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		show_main_menu()
	)
	vbox.add_child(back_btn)
	return bg


# ==============================================================================
# 5. SETTINGS MODAL (Audio Buses, AR/EN RTL, Joystick, Touch, Shake, Vib, DMG, FPS)
# ==============================================================================
func _build_settings_screen() -> Control:
	var bg: ColorRect = _make_backdrop()
	var center: CenterContainer = CenterContainer.new()
	bg.add_child(center)
	UiTheme.set_full_rect(center)

	var panel: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_OUTLINE, 4, 18, 28, 18)
	panel.custom_minimum_size = Vector2(700.0, 0.0)
	center.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 11)
	panel.add_child(vbox)

	vbox.add_child(UiTheme.make_label(Localization.tr_key("settings_title"), 28, GameConfig.COL_WARM_BONE))

	var s: Dictionary = SaveManager.settings
	# Language toggle
	vbox.add_child(_make_choice_row(
		Localization.tr_key("settings_language"),
		Localization.tr_key("settings_lang_ar"),
		Localization.tr_key("settings_lang_en"),
		str(s["lang"]) == "ar",
		func(is_a: bool) -> void:
			AudioManager.play_sfx("ui_click")
			SaveManager.update_setting("lang", "ar" if is_a else "en")
	))

	# Music & SFX sliders wired directly to AudioServer Buses (styled, >= 260px wide!)
	vbox.add_child(_make_slider_row(Localization.tr_key("settings_music"), float(s["music_volume"]), func(val: float) -> void:
		SaveManager.update_setting("music_volume", val)
		AudioManager.apply_volumes_from_settings()
	))
	vbox.add_child(_make_slider_row(Localization.tr_key("settings_sfx"), float(s["sfx_volume"]), func(val: float) -> void:
		SaveManager.update_setting("sfx_volume", val)
		AudioManager.apply_volumes_from_settings()
	))

	# Joystick & Touch Size
	vbox.add_child(_make_choice_row(
		Localization.tr_key("settings_joystick"),
		Localization.tr_key("settings_joy_free"),
		Localization.tr_key("settings_joy_fixed"),
		str(s["joystick_mode"]) == "free",
		func(is_a: bool) -> void:
			AudioManager.play_sfx("ui_click")
			SaveManager.update_setting("joystick_mode", "free" if is_a else "fixed")
			show_settings(_settings_return_target)
	))
	vbox.add_child(_make_choice_row(
		Localization.tr_key("settings_touch_size"),
		Localization.tr_key("settings_touch_normal"),
		Localization.tr_key("settings_touch_large"),
		str(s["touch_size"]) == "normal",
		func(is_a: bool) -> void:
			AudioManager.play_sfx("ui_click")
			SaveManager.update_setting("touch_size", "normal" if is_a else "large")
			show_settings(_settings_return_target)
	))

	# 4 Boolean Toggles in 2x2 grid
	var tgrid: GridContainer = GridContainer.new()
	tgrid.columns = 2
	tgrid.add_theme_constant_override("h_separation", 12)
	tgrid.add_theme_constant_override("v_separation", 8)
	vbox.add_child(tgrid)

	for pair in [
		["screen_shake", "settings_shake"],
		["vibration", "settings_vibration"],
		["damage_numbers", "settings_dmg_nums"],
		["show_fps", "settings_fps"],
	]:
		var skey: String = pair[0]
		var lkey: String = pair[1]
		var is_on: bool = bool(s[skey])
		var tb: Button = Button.new()
		tb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tb.text = "%s: %s" % [Localization.tr_key(lkey), Localization.tr_key("settings_on" if is_on else "settings_off")]
		UiTheme.style_button(tb, Color("#2f5938") if is_on else Color("#362b38"), Color("#3e7349") if is_on else Color("#4a3b4d"), GameConfig.COL_OUTLINE, 16)
		var cap_k: String = skey
		tb.pressed.connect(func() -> void:
			AudioManager.play_sfx("ui_click")
			SaveManager.update_setting(cap_k, not bool(SaveManager.settings[cap_k]))
			show_settings(_settings_return_target)
		)
		tgrid.add_child(tb)

	var save_btn: Button = Button.new()
	save_btn.text = Localization.tr_key("settings_save_back")
	save_btn.custom_minimum_size = Vector2(220.0, 48.0)
	save_btn.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	UiTheme.style_button(save_btn, GameConfig.COL_FUNGAL_CRIMSON, GameConfig.COL_FUNGAL_CRIMSON_HI, GameConfig.COL_OUTLINE, 19)
	save_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		if _settings_return_target == "pause":
			hide_all()
			settings_closed.emit()
		else:
			show_main_menu()
	)
	vbox.add_child(save_btn)
	return bg


# ==============================================================================
# 6. LOCAL WI-FI CO-OP LOBBY (ENetMultiplayerPeer + UDP Auto Discovery + Manual IP)
# ==============================================================================
func _build_coop_screen() -> Control:
	var bg: ColorRect = _make_backdrop()
	var margin: MarginContainer = _make_screen_margin(bg)
	var panel: PanelContainer = PanelContainer.new()
	panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	UiTheme.style_panel(panel, GameConfig.COL_PANEL_BG, GameConfig.COL_OUTLINE, 4, 18, 24, 16)
	margin.add_child(panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_theme_constant_override("separation", 12)
	panel.add_child(vbox)

	var header: HBoxContainer = HBoxContainer.new()
	header.add_theme_constant_override("separation", 10)
	vbox.add_child(header)
	var wic: TextureRect = TextureRect.new()
	wic.texture = UiTheme.load_tex("res://assets/icons/wifi.svg")
	wic.custom_minimum_size = Vector2(32.0, 32.0)
	wic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	header.add_child(wic)
	header.add_child(UiTheme.make_label(Localization.tr_key("coop_title"), 26, GameConfig.COL_WARM_BONE, UiTheme.align_start()))

	var cols: HBoxContainer = HBoxContainer.new()
	cols.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cols.size_flags_vertical = Control.SIZE_EXPAND_FILL
	cols.add_theme_constant_override("separation", 16)
	vbox.add_child(cols)

	# Host / Create Room column
	var host_card: PanelContainer = PanelContainer.new()
	host_card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	host_card.size_flags_vertical = Control.SIZE_EXPAND_FILL
	host_card.size_flags_stretch_ratio = 0.85
	UiTheme.style_panel(host_card, GameConfig.COL_PANEL_INNER, GameConfig.COL_OUTLINE, 3, 14, 16, 14)
	cols.add_child(host_card)
	var hv: VBoxContainer = VBoxContainer.new()
	hv.add_theme_constant_override("separation", 10)
	host_card.add_child(hv)

	var create_btn: Button = Button.new()
	create_btn.text = Localization.tr_key("coop_create")
	create_btn.custom_minimum_size = Vector2(0.0, 48.0)
	UiTheme.style_button(create_btn, Color("#1c5e70"), Color("#267e96"), GameConfig.COL_OUTLINE, 19)
	create_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		NetworkManager.host_loadout = {"hero_id": _selected_hero, "starter_weapon": _selected_weapon}
		NetworkManager.create_host_room()
	)
	hv.add_child(create_btn)

	_coop_code_lbl = UiTheme.make_label("", 26, GameConfig.COL_AMBER_BRIGHT)
	hv.add_child(_coop_code_lbl)

	_coop_status_lbl = UiTheme.make_label(Localization.tr_key("coop_scanning"), 15, GameConfig.COL_MUTED_BONE)
	_coop_status_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hv.add_child(_coop_status_lbl)

	var sp_h: Control = Control.new()
	sp_h.size_flags_vertical = Control.SIZE_EXPAND_FILL
	hv.add_child(sp_h)

	_coop_start_btn = _make_icon_btn(Localization.tr_key("coop_start_run"), "res://assets/icons/play.svg", GameConfig.COL_FUNGAL_CRIMSON, GameConfig.COL_FUNGAL_CRIMSON_HI, 20)
	_coop_start_btn.custom_minimum_size = Vector2(0.0, 50.0)
	_coop_start_btn.disabled = not NetworkManager.is_coop_host()
	_coop_start_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		start_coop_host_requested.emit(_selected_danger)
	)
	hv.add_child(_coop_start_btn)

	# Join Room column (generous width for comfortable IP input!)
	var join_card: PanelContainer = PanelContainer.new()
	join_card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	join_card.size_flags_vertical = Control.SIZE_EXPAND_FILL
	join_card.size_flags_stretch_ratio = 1.15
	UiTheme.style_panel(join_card, GameConfig.COL_PANEL_INNER, GameConfig.COL_OUTLINE, 3, 14, 16, 14)
	cols.add_child(join_card)
	var jv: VBoxContainer = VBoxContainer.new()
	jv.add_theme_constant_override("separation", 10)
	join_card.add_child(jv)

	jv.add_child(UiTheme.make_label(Localization.tr_key("coop_join"), 20, GameConfig.COL_AMBER_BRIGHT, UiTheme.align_start()))
	_coop_rooms_box = VBoxContainer.new()
	_coop_rooms_box.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_coop_rooms_box.add_theme_constant_override("separation", 8)
	jv.add_child(_coop_rooms_box)

	var man_row: HBoxContainer = HBoxContainer.new()
	man_row.add_theme_constant_override("separation", 10)
	jv.add_child(man_row)

	_coop_ip_input = LineEdit.new()
	_coop_ip_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_coop_ip_input.custom_minimum_size = Vector2(300.0, 46.0)
	_coop_ip_input.placeholder_text = Localization.tr_key("coop_manual_placeholder")
	_coop_ip_input.add_theme_font_override("font", UiTheme.get_font_bold())
	_coop_ip_input.add_theme_font_size_override("font_size", 16)
	_coop_ip_input.add_theme_stylebox_override("normal", UiTheme.make_box(Color("#1c1724"), GameConfig.COL_OUTLINE, 3, 10, 12, 8))
	man_row.add_child(_coop_ip_input)

	var join_btn: Button = Button.new()
	join_btn.text = Localization.tr_key("coop_join_btn")
	join_btn.custom_minimum_size = Vector2(118.0, 46.0)
	UiTheme.style_button(join_btn, GameConfig.COL_AMBER_GOLD, Color("#e8a83c"), GameConfig.COL_OUTLINE, 17, GameConfig.COL_OUTLINE)
	join_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		NetworkManager.guest_loadout = {"hero_id": _selected_hero, "starter_weapon": _selected_weapon}
		NetworkManager.join_host_room(_coop_ip_input.text)
	)
	man_row.add_child(join_btn)

	var back_btn: Button = Button.new()
	back_btn.text = Localization.tr_key("btn_back")
	back_btn.custom_minimum_size = Vector2(160.0, 46.0)
	back_btn.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	UiTheme.style_button(back_btn, Color("#322b3b"), Color("#443a50"), GameConfig.COL_OUTLINE, 19)
	back_btn.pressed.connect(func() -> void:
		AudioManager.play_sfx("ui_click")
		NetworkManager.disconnect_all(true)
		show_main_menu()
	)
	vbox.add_child(back_btn)

	_refresh_coop_rooms(NetworkManager.get_discovered_rooms())
	return bg


func _on_net_status_changed(n_role: String, state: String, info: String) -> void:
	if not is_instance_valid(_coop_status_lbl):
		return
	if n_role == "host" and state == "waiting":
		_coop_code_lbl.text = "%s: %s\n%s: %s" % [Localization.tr_key("coop_room_code"), info, Localization.tr_key("coop_ip_label"), NetworkManager.host_ip]
		_coop_status_lbl.text = Localization.tr_key("coop_waiting")
		_coop_start_btn.disabled = true
	elif n_role == "host" and state == "connected":
		_coop_status_lbl.text = Localization.tr_key("coop_connected_host")
		_coop_start_btn.disabled = false
	elif n_role == "guest" and state == "connected":
		_coop_status_lbl.text = Localization.tr_key("coop_connected_guest")
		_coop_start_btn.disabled = true
	elif state == "error":
		_coop_status_lbl.text = Localization.tr_key("coop_connect_err")
		_coop_start_btn.disabled = true


func _on_rooms_discovered(rooms: Array) -> void:
	_refresh_coop_rooms(rooms)


func _refresh_coop_rooms(rooms: Array) -> void:
	if not is_instance_valid(_coop_rooms_box):
		return
	for ch in _coop_rooms_box.get_children():
		ch.queue_free()
	if rooms.is_empty():
		var empty_lbl: Label = UiTheme.make_label(Localization.tr_key("coop_no_rooms"), 14, GameConfig.COL_MUTED_BONE, HORIZONTAL_ALIGNMENT_CENTER, false)
		empty_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_coop_rooms_box.add_child(empty_lbl)
		return
	for rm in rooms:
		var ip_str: String = str(rm["ip"])
		var code_str: String = str(rm["code"])
		var rb: Button = Button.new()
		rb.text = Localization.tr_fmt("coop_join_found_fmt", [code_str, ip_str])
		rb.custom_minimum_size = Vector2(0.0, 46.0)
		UiTheme.style_button(rb, Color("#2f5938"), Color("#3e7349"), GameConfig.COL_OUTLINE, 17)
		rb.pressed.connect(func() -> void:
			AudioManager.play_sfx("ui_click")
			NetworkManager.guest_loadout = {"hero_id": _selected_hero, "starter_weapon": _selected_weapon}
			NetworkManager.join_host_room(ip_str)
		)
		_coop_rooms_box.add_child(rb)


# --- Helpers ---

func _make_backdrop() -> ColorRect:
	var bg: ColorRect = ColorRect.new()
	UiTheme.set_full_rect(bg)
	bg.color = Color(0.06, 0.05, 0.09, 0.78)
	Localization.apply_layout_direction(bg)
	return bg


func _make_screen_margin(parent: Control) -> MarginContainer:
	var m: MarginContainer = MarginContainer.new()
	m.add_theme_constant_override("margin_left", 38)
	m.add_theme_constant_override("margin_right", 38)
	m.add_theme_constant_override("margin_top", 22)
	m.add_theme_constant_override("margin_bottom", 22)
	parent.add_child(m)
	UiTheme.set_full_rect(m)
	return m


func _make_spores_pill() -> PanelContainer:
	var pill: PanelContainer = PanelContainer.new()
	UiTheme.style_panel(pill, Color("#332718"), GameConfig.COL_AMBER_GOLD, 3, 12, 12, 6)
	var hb: HBoxContainer = HBoxContainer.new()
	hb.add_theme_constant_override("separation", 8)
	pill.add_child(hb)
	var ic: TextureRect = TextureRect.new()
	ic.texture = UiTheme.load_tex("res://assets/sprites/golden_spore.png")
	ic.custom_minimum_size = Vector2(26.0, 26.0)
	ic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	hb.add_child(ic)
	hb.add_child(UiTheme.make_label(str(int(SaveManager.meta["golden_spores"])), 20, GameConfig.COL_AMBER_BRIGHT))
	return pill


func _make_icon_btn(text: String, icon_path: String, bg: Color, hover: Color, fsize: int) -> Button:
	var b: Button = Button.new()
	b.text = text
	b.icon = UiTheme.load_tex(icon_path)
	b.expand_icon = true
	UiTheme.style_button(b, bg, hover, GameConfig.COL_OUTLINE, fsize)
	return b


func _make_choice_row(label_text: String, opt_a: String, opt_b: String, a_selected: bool, on_pick: Callable) -> HBoxContainer:
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	var lbl: Label = UiTheme.make_label(label_text, 18, GameConfig.COL_WARM_BONE, UiTheme.align_start())
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(lbl)

	var ba: Button = Button.new()
	ba.text = opt_a
	ba.custom_minimum_size = Vector2(130.0, 40.0)
	UiTheme.style_button(ba, GameConfig.COL_AMBER_GOLD if a_selected else Color("#322b3b"), Color("#443a50"), GameConfig.COL_OUTLINE, 16, GameConfig.COL_OUTLINE if a_selected else GameConfig.COL_WARM_BONE)
	ba.pressed.connect(func() -> void: on_pick.call(true))
	row.add_child(ba)

	var bb: Button = Button.new()
	bb.text = opt_b
	bb.custom_minimum_size = Vector2(130.0, 40.0)
	UiTheme.style_button(bb, GameConfig.COL_AMBER_GOLD if not a_selected else Color("#322b3b"), Color("#443a50"), GameConfig.COL_OUTLINE, 16, GameConfig.COL_OUTLINE if not a_selected else GameConfig.COL_WARM_BONE)
	bb.pressed.connect(func() -> void: on_pick.call(false))
	row.add_child(bb)
	return row


func _make_slider_row(label_text: String, init_val: float, on_change: Callable) -> HBoxContainer:
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	var lbl: Label = UiTheme.make_label(label_text, 18, GameConfig.COL_WARM_BONE, UiTheme.align_start())
	lbl.custom_minimum_size = Vector2(170.0, 0.0)
	row.add_child(lbl)

	var slider: HSlider = HSlider.new()
	UiTheme.style_hslider(slider, 260.0)
	slider.min_value = 0.0
	slider.max_value = 1.0
	slider.step = 0.05
	slider.value = init_val
	var pct_lbl: Label = UiTheme.make_label("%d%%" % roundi(init_val * 100.0), 17, GameConfig.COL_AMBER_BRIGHT)
	pct_lbl.custom_minimum_size = Vector2(60.0, 0.0)
	slider.value_changed.connect(func(v: float) -> void:
		pct_lbl.text = "%d%%" % roundi(v * 100.0)
		on_change.call(v)
	)
	row.add_child(slider)
	row.add_child(pct_lbl)
	return row
