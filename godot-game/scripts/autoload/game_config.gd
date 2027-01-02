extends Node

const ARENA_WIDTH: float = 1760.0
const ARENA_HEIGHT: float = 1120.0
const WALL_PADDING: float = 70.0

const ARENA_LEFT: float = WALL_PADDING
const ARENA_TOP: float = WALL_PADDING
const ARENA_RIGHT: float = ARENA_WIDTH - WALL_PADDING
const ARENA_BOTTOM: float = ARENA_HEIGHT - WALL_PADDING
const ARENA_PLAY_WIDTH: float = ARENA_WIDTH - WALL_PADDING * 2.0
const ARENA_PLAY_HEIGHT: float = ARENA_HEIGHT - WALL_PADDING * 2.0
const ARENA_CENTER: Vector2 = Vector2(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5)

const SAFE_SPAWN_CLEARANCE: float = 65.0

# Physics Layers (bitmask values matching project.godot layer_names)
const LAYER_WALLS: int = 1 << 0
const LAYER_PLAYERS: int = 1 << 1
const LAYER_ENEMIES: int = 1 << 2
const LAYER_PLAYER_PROJ: int = 1 << 3
const LAYER_ENEMY_PROJ: int = 1 << 4
const LAYER_HAZARDS: int = 1 << 5
const LAYER_PICKUPS: int = 1 << 6
const LAYER_DESTRUCTIBLES: int = 1 << 7

# Player defaults
const PLAYER_BASE_HP: int = 100
const PLAYER_RADIUS: float = 18.0
const PLAYER_MAX_WEAPONS: int = 6
const WEAPON_RING_RADIUS_X: float = 56.0
const WEAPON_RING_RADIUS_Y: float = 48.0
const PLAYER_MOVE_SPEED: float = 274.0
const PLAYER_ACCEL: float = 20.0
const PLAYER_FRICTION: float = 15.0
const PLAYER_DASH_SPEED: float = 760.0
const PLAYER_DASH_DURATION: float = 0.16
const PLAYER_DASH_IFRAMES: float = 0.26
const PLAYER_DASH_COOLDOWN: float = 1.15
const PLAYER_POST_HIT_INVULN: float = 0.65
const PLAYER_BASE_MAGNET_RADIUS: float = 136.0
const PLAYER_PICKUP_RADIUS: float = 30.0
const PLAYER_BASE_XP_TO_LEVEL: int = 105
const PLAYER_XP_LEVEL_GROWTH: float = 1.38

# Game feel & combat juice
const HIT_FLASH_DURATION: float = 0.07
const HITSTOP_MICRO_SEC: float = 0.025
const HITSTOP_PLAYER_HURT_SEC: float = 0.042
const PERFECT_DODGE_SLOWMO_SCALE: float = 0.30
const PERFECT_DODGE_SLOWMO_REAL_SEC: float = 0.15
const PERFECT_DODGE_COOLDOWN: float = 4.0
const PERFECT_DODGE_RADIUS: float = 78.0
const PERFECT_DODGE_COMBO_WINDOW: float = 8.0
const BURROW_TELEGRAPH_DURATION: float = 0.8
const WAVE_CLEAR_DELAY: float = 0.85

# Power-ups
const POWERUP_SPAWN_MIN: float = 14.0
const POWERUP_SPAWN_MAX: float = 20.0
const POWERUP_MAX_ON_MAP: int = 2
const POWERUP_LIFETIME: float = 12.0
const POWERUP_WARN_BLINK: float = 3.0
const POWERUP_PICKUP_RADIUS: float = 34.0
const POWERUP_STEALTH_DURATION: float = 5.0
const POWERUP_CLONE_DURATION: float = 8.0
const POWERUP_SHIELD_DURATION: float = 6.0
const POWERUP_SHIELD_HITS: int = 3
const POWERUP_MEGA_BOMB_RADIUS: float = 330.0

# Co-op scaling & revive
const COOP_DENSITY_MULT: float = 1.65
const COOP_ENEMY_HP_MULT: float = 1.40
const COOP_HAZARD_TEMPO_MULT: float = 0.72
const COOP_REVIVE_RADIUS: float = 66.0
const COOP_REVIVE_DURATION: float = 2.5
const COOP_REVIVE_HP_FRACTION: float = 0.40
const COOP_PORT: int = 27845
const COOP_DISCOVERY_PORT: int = 27846

# Fungal Depths Flat-Matte Cartoon Palette (thick 3px #0b0a0c outlines, ZERO neon, ZERO yellow divider lines)
const COL_OUTLINE: Color = Color("#0b0a0c")
const COL_VOID_BG: Color = Color("#1a1621")
const COL_PANEL_BG: Color = Color("#241e2c")
const COL_PANEL_INNER: Color = Color("#2e2738")
const COL_PANEL_BORDER: Color = Color("#0b0a0c")
const COL_CURSED_BORDER: Color = Color("#7d2238")
const COL_CURSED_BG: Color = Color("#2b151e")
const COL_EVOLVED_BORDER: Color = Color("#d4922a")

const COL_WARM_BONE: Color = Color("#f0e6d2")
const COL_MUTED_BONE: Color = Color("#bdb2a2")
const COL_FUNGAL_CRIMSON: Color = Color("#b53447")
const COL_FUNGAL_CRIMSON_HI: Color = Color("#d44b5e")
const COL_AMBER_GOLD: Color = Color("#d4922a")
const COL_AMBER_BRIGHT: Color = Color("#f2cf7e")
const COL_STAT_POS: Color = Color("#78d97c")
const COL_STAT_NEG: Color = Color("#e86b6b")

const COL_SHROOM_CAP: Color = Color("#9e2b52")
const COL_SHROOM_CAP_HI: Color = Color("#c43e6b")
const COL_SHROOM_CAP_SHADE: Color = Color("#691936")
const COL_SHROOM_SPOT: Color = Color("#f3e9d2")
const COL_SHROOM_STALK: Color = Color("#f2e8d4")
const COL_SHROOM_STALK_SHADE: Color = Color("#d9ccb2")
const COL_SHROOM_FOOT: Color = Color("#d6c5a9")

const COL_P2_CAP: Color = Color("#1c8ea6")
const COL_P2_CAP_HI: Color = Color("#3bc2db")
const COL_P2_CAP_SHADE: Color = Color("#105669")
const COL_P2_SPOT: Color = Color("#f7cf59")
const COL_P2_BANDANA: Color = Color("#e69b28")
const COL_P2_BANDANA_SHADE: Color = Color("#a66812")
const COL_P2_RING: Color = Color("#3bc2db")
const COL_P1_RING: Color = Color("#d44b5e")

const COL_STEALTH_PURPLE: Color = Color("#9b6bff")
const COL_CLONE_CYAN: Color = Color("#5eead4")
const COL_CLONE_DEEP: Color = Color("#1d8a8a")
const COL_SHIELD_BLUE: Color = Color("#4dc4ff")
const COL_BOMB_RED: Color = Color("#e84338")
const COL_BOMB_GOLD: Color = Color("#ffd24d")

const COL_EMBER: Color = Color("#e87028")
const COL_EMBER_BRIGHT: Color = Color("#f7c948")
const COL_VENOM: Color = Color("#6dc43b")
const COL_VENOM_BRIGHT: Color = Color("#a5e862")
const COL_VENOM_DARK: Color = Color("#397321")
const COL_SPAWN_RED: Color = Color("#db3842")
const COL_LASER_CORE: Color = Color("#fff6d6")
const COL_LASER_OUTER: Color = Color("#ff4238")
const COL_LASER_SCORCH: Color = Color("#ff8a2b")

const TIER_COLORS: Array[Color] = [
	Color("#e6dbc6"),
	Color("#63a89a"),
	Color("#d4922a"),
	Color("#c4464b"),
]

const BIOME_PALETTES: Dictionary = {
	"fungal": {
		"wall_outer": Color("#19141d"),
		"wall_deep": Color("#211b27"),
		"wall_deep_hi": Color("#2d2536"),
		"wall_deep_shade": Color("#141019"),
		"wall_mid": Color("#302935"),
		"wall_mid_hi": Color("#413747"),
		"wall_mid_shade": Color("#1e1923"),
		"wall_rim": Color("#423a3f"),
		"wall_rim_hi": Color("#594f54"),
		"wall_rim_shade": Color("#282328"),
		"floor_base": Color("#524846"),
		"floor_light": Color("#5d524f"),
		"floor_tile": Color("#4c4241"),
		"floor_dark": Color("#3f3636"),
		"pebble_light": Color("#6d605d"),
		"pebble_dark": Color("#393131"),
		"crack_color": Color("#2c2426"),
		"moss_color": Color("#4b6147"),
		"moss_hi": Color("#66825e"),
		"accent_glow": Color("#7a3145"),
		"rock_fill": Color("#423a40"),
		"rock_highlight": Color("#594f56"),
		"rock_shadow": Color("#282329"),
	},
	"ember": {
		"wall_outer": Color("#1a1010"),
		"wall_deep": Color("#251615"),
		"wall_deep_hi": Color("#341f1d"),
		"wall_deep_shade": Color("#140b0b"),
		"wall_mid": Color("#36201c"),
		"wall_mid_hi": Color("#4a2d27"),
		"wall_mid_shade": Color("#211311"),
		"wall_rim": Color("#482d26"),
		"wall_rim_hi": Color("#613e34"),
		"wall_rim_shade": Color("#2b1915"),
		"floor_base": Color("#45332f"),
		"floor_light": Color("#523d37"),
		"floor_tile": Color("#3e2d29"),
		"floor_dark": Color("#312320"),
		"pebble_light": Color("#664c44"),
		"pebble_dark": Color("#291c1a"),
		"crack_color": Color("#c95224"),
		"moss_color": Color("#5c2d1f"),
		"moss_hi": Color("#b84c22"),
		"accent_glow": Color("#d96b27"),
		"rock_fill": Color("#3d2b27"),
		"rock_highlight": Color("#573e38"),
		"rock_shadow": Color("#221614"),
	},
	"venom": {
		"wall_outer": Color("#0f1816"),
		"wall_deep": Color("#15231f"),
		"wall_deep_hi": Color("#1e332d"),
		"wall_deep_shade": Color("#0a1210"),
		"wall_mid": Color("#1e332c"),
		"wall_mid_hi": Color("#2b473e"),
		"wall_mid_shade": Color("#13211d"),
		"wall_rim": Color("#2b443b"),
		"wall_rim_hi": Color("#3c5e52"),
		"wall_rim_shade": Color("#192924"),
		"floor_base": Color("#34443e"),
		"floor_light": Color("#40544c"),
		"floor_tile": Color("#2e3d37"),
		"floor_dark": Color("#26342f"),
		"pebble_light": Color("#50695f"),
		"pebble_dark": Color("#1e2b26"),
		"crack_color": Color("#488c42"),
		"moss_color": Color("#2e6638"),
		"moss_hi": Color("#59a64c"),
		"accent_glow": Color("#65b849"),
		"rock_fill": Color("#2c3e38"),
		"rock_highlight": Color("#3f574f"),
		"rock_shadow": Color("#192622"),
	},
}

# Danger Levels 1..5 scaling (HP, speed, density, spore reward bonus)
const DANGER_LEVELS: Array[Dictionary] = [
	{"level": 1, "hp_mult": 1.0, "speed_mult": 1.0, "density_mult": 1.0, "elite_bonus": 0.0, "spore_mult": 1.0},
	{"level": 2, "hp_mult": 1.18, "speed_mult": 1.05, "density_mult": 1.14, "elite_bonus": 0.08, "spore_mult": 1.25},
	{"level": 3, "hp_mult": 1.38, "speed_mult": 1.10, "density_mult": 1.28, "elite_bonus": 0.16, "spore_mult": 1.55},
	{"level": 4, "hp_mult": 1.62, "speed_mult": 1.15, "density_mult": 1.42, "elite_bonus": 0.24, "spore_mult": 1.90},
	{"level": 5, "hp_mult": 1.92, "speed_mult": 1.21, "density_mult": 1.58, "elite_bonus": 0.34, "spore_mult": 2.35},
]


static func get_biome_for_wave(wave_number: int) -> String:
	if wave_number >= 11:
		return "venom"
	if wave_number >= 6:
		return "ember"
	return "fungal"


static func get_biome_palette(biome_id: String) -> Dictionary:
	return BIOME_PALETTES.get(biome_id, BIOME_PALETTES["fungal"])


static func get_danger_config(danger_level: int) -> Dictionary:
	var idx: int = clampi(danger_level - 1, 0, DANGER_LEVELS.size() - 1)
	return DANGER_LEVELS[idx]


static func get_arena_rect() -> Rect2:
	return Rect2(ARENA_LEFT, ARENA_TOP, ARENA_PLAY_WIDTH, ARENA_PLAY_HEIGHT)
