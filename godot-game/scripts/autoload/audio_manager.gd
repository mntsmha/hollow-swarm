extends Node

const BUS_MASTER: String = "Master"
const BUS_MUSIC: String = "Music"
const BUS_SFX: String = "SFX"

const MAX_SFX_PLAYERS: int = 12
const BGM_PATH: String = "res://assets/audio/cavern_theme.wav"

const SFX_FILES: Dictionary = {
	"melee_swing": "res://assets/audio/melee_swing.wav",
	"scythe_sweep": "res://assets/audio/scythe_sweep.wav",
	"shot_spine": "res://assets/audio/shot_spine.wav",
	"shot_ember": "res://assets/audio/shot_ember.wav",
	"shot_venom": "res://assets/audio/shot_venom.wav",
	"hit_soft": "res://assets/audio/hit_soft.wav",
	"hit_heavy": "res://assets/audio/hit_heavy.wav",
	"enemy_death": "res://assets/audio/enemy_death.wav",
	"elite_death": "res://assets/audio/elite_death.wav",
	"dash": "res://assets/audio/dash.wav",
	"perfect_dodge": "res://assets/audio/perfect_dodge.wav",
	"shard_pickup": "res://assets/audio/shard_pickup.wav",
	"mega_bomb": "res://assets/audio/mega_bomb.wav",
	"explosion": "res://assets/audio/explosion.wav",
	"meteor_warn": "res://assets/audio/meteor_warn.wav",
	"meteor_impact": "res://assets/audio/meteor_impact.wav",
	"laser_charge": "res://assets/audio/laser_charge.wav",
	"laser_tick": "res://assets/audio/laser_tick.wav",
	"powerup": "res://assets/audio/powerup.wav",
	"shield_block": "res://assets/audio/shield_block.wav",
	"level_up": "res://assets/audio/level_up.wav",
	"evolve": "res://assets/audio/evolve.wav",
	"chest_open": "res://assets/audio/chest_open.wav",
	"player_hurt": "res://assets/audio/player_hurt.wav",
	"revive": "res://assets/audio/revive.wav",
	"ui_click": "res://assets/audio/ui_click.wav",
	"ui_buy": "res://assets/audio/ui_buy.wav",
	"wave_clear": "res://assets/audio/wave_clear.wav",
	"gameover": "res://assets/audio/gameover.wav",
}

const THROTTLE_MS: Dictionary = {
	"melee_swing": 75,
	"scythe_sweep": 90,
	"shot_spine": 75,
	"shot_ember": 95,
	"shot_venom": 90,
	"hit_soft": 65,
	"hit_heavy": 75,
	"enemy_death": 80,
	"elite_death": 140,
	"dash": 140,
	"perfect_dodge": 180,
	"shard_pickup": 95,
	"mega_bomb": 200,
	"explosion": 100,
	"meteor_warn": 260,
	"meteor_impact": 120,
	"laser_charge": 300,
	"laser_tick": 150,
	"powerup": 140,
	"shield_block": 120,
	"level_up": 250,
	"evolve": 350,
	"chest_open": 250,
	"player_hurt": 200,
	"revive": 250,
	"ui_click": 55,
	"ui_buy": 80,
	"wave_clear": 300,
	"gameover": 300,
}

const UI_ALLOWED_SFX: Dictionary = {
	"ui_click": true,
	"ui_buy": true,
	"wave_clear": true,
	"gameover": true,
	"evolve": true,
}

const MUSIC_HEADROOM_DB: float = -6.0
const SFX_HEADROOM_DB: float = -3.5

var combat_sfx_enabled: bool = false

var _bgm_player: AudioStreamPlayer
var _sfx_pool: Array[AudioStreamPlayer] = []
var _sfx_cursor: int = 0
var _streams: Dictionary = {}
var _last_played_ms: Dictionary = {}
var _duck_tween: Tween = null
var _bgm_mode: String = "menu"


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_bgm_player = AudioStreamPlayer.new()
	_bgm_player.bus = BUS_MUSIC
	_bgm_player.finished.connect(_on_bgm_finished)
	add_child(_bgm_player)

	for i in range(MAX_SFX_PLAYERS):
		var p: AudioStreamPlayer = AudioStreamPlayer.new()
		p.bus = BUS_SFX
		add_child(p)
		_sfx_pool.append(p)

	_preload_audio()
	apply_volumes_from_settings()
	set_bgm_mode("menu", true)
	if _bgm_player.stream != null:
		_bgm_player.play()


func _preload_audio() -> void:
	if ResourceLoader.exists(BGM_PATH):
		var bgm_res: Resource = load(BGM_PATH)
		if bgm_res is AudioStream:
			_bgm_player.stream = bgm_res as AudioStream
			if bgm_res is AudioStreamWAV:
				(bgm_res as AudioStreamWAV).loop_mode = AudioStreamWAV.LOOP_FORWARD
	for key in SFX_FILES.keys():
		var path: String = str(SFX_FILES[key])
		if ResourceLoader.exists(path):
			var res: Resource = load(path)
			if res is AudioStream:
				_streams[key] = res


func _on_bgm_finished() -> void:
	if _bgm_player.stream != null:
		_bgm_player.play()


func apply_volumes_from_settings() -> void:
	var music_vol: float = clampf(float(SaveManager.settings.get("music_volume", 0.75)), 0.0, 1.0)
	var sfx_vol: float = clampf(float(SaveManager.settings.get("sfx_volume", 0.85)), 0.0, 1.0)
	_set_bus_linear(BUS_MUSIC, music_vol, MUSIC_HEADROOM_DB)
	_set_bus_linear(BUS_SFX, sfx_vol, SFX_HEADROOM_DB)


func _set_bus_linear(bus_name: String, linear: float, headroom_db: float = 0.0) -> void:
	var idx: int = AudioServer.get_bus_index(bus_name)
	if idx < 0:
		return
	if linear <= 0.001:
		AudioServer.set_bus_mute(idx, true)
	else:
		AudioServer.set_bus_mute(idx, false)
		AudioServer.set_bus_volume_db(idx, linear_to_db(linear) + headroom_db)


func set_bgm_mode(mode: String, immediate: bool = false) -> void:
	_bgm_mode = mode
	var music_idx: int = AudioServer.get_bus_index(BUS_MUSIC)
	if music_idx < 0:
		return
	var target_cutoff: float = 2400.0
	var target_db_offset: float = -3.0
	if mode == "menu":
		target_cutoff = 560.0
		target_db_offset = -12.5
	elif mode == "shop":
		target_cutoff = 920.0
		target_db_offset = -8.5
	elif mode == "challenge":
		target_cutoff = 3200.0
		target_db_offset = -1.5

	var lpf: AudioEffectLowPassFilter = null
	if AudioServer.get_bus_effect_count(music_idx) > 0:
		var eff: AudioEffect = AudioServer.get_bus_effect(music_idx, 0)
		if eff is AudioEffectLowPassFilter:
			lpf = eff as AudioEffectLowPassFilter

	if _duck_tween != null and _duck_tween.is_valid():
		_duck_tween.kill()

	if immediate:
		_bgm_player.volume_db = target_db_offset
		if lpf != null:
			lpf.cutoff_hz = target_cutoff
		return

	_duck_tween = create_tween()
	_duck_tween.set_parallel(true)
	_duck_tween.tween_property(_bgm_player, "volume_db", target_db_offset, 0.55).set_trans(Tween.TRANS_SINE)
	if lpf != null:
		_duck_tween.tween_property(lpf, "cutoff_hz", target_cutoff, 0.55).set_trans(Tween.TRANS_SINE)


func play_sfx(sound_id: String, volume_db: float = 0.0, pitch_min: float = 0.94, pitch_max: float = 1.07) -> void:
	if not _streams.has(sound_id):
		return
	if not combat_sfx_enabled and not UI_ALLOWED_SFX.has(sound_id):
		return
	var now_ms: int = Time.get_ticks_msec()
	var min_gap: int = int(THROTTLE_MS.get(sound_id, 70))
	var last_ms: int = int(_last_played_ms.get(sound_id, -9999))
	if now_ms - last_ms < min_gap:
		return
	_last_played_ms[sound_id] = now_ms

	var player: AudioStreamPlayer = _sfx_pool[_sfx_cursor]
	_sfx_cursor = (_sfx_cursor + 1) % MAX_SFX_PLAYERS
	player.stream = _streams[sound_id] as AudioStream
	player.volume_db = volume_db
	player.pitch_scale = randf_range(pitch_min, pitch_max)
	player.play()


func vibrate_ms(duration_ms: int) -> void:
	if bool(SaveManager.settings.get("vibration", true)):
		Input.vibrate_handheld(duration_ms)
