extends Node

signal status_changed(role: String, state: String, info: String)
signal rooms_discovered_changed(rooms: Array)
signal peer_loadout_received(loadout: Dictionary)
signal run_start_received(config: Dictionary)
signal snapshot_received(snapshot: Dictionary)
signal guest_input_received(input_data: Dictionary)
signal net_event_received(event_data: Dictionary)
signal shop_sync_received(shop_data: Dictionary)
signal shop_action_received(action_data: Dictionary)
signal peer_disconnected_graceful

const DISCOVERY_MAGIC: String = "DEEPSWARM_LAN_V2"
const BROADCAST_INTERVAL: float = 0.75
const ROOM_EXPIRE_SEC: float = 3.2

var role: String = "solo" # "solo", "host", "guest"
var is_connected_peer: bool = false
var room_code: String = ""
var host_ip: String = ""
var remote_peer_id: int = 0
var guest_loadout: Dictionary = {"hero_id": "classic", "starter_weapon": "spine_shooter"}
var host_loadout: Dictionary = {"hero_id": "classic", "starter_weapon": "spine_shooter"}

var _enet: ENetMultiplayerPeer = null
var _udp_broadcaster: PacketPeerUDP = null
var _udp_listener: PacketPeerUDP = null
var _broadcast_timer: float = 0.0
var _discovered_rooms: Dictionary = {} # ip -> {ip, code, hero, seen_at}
var _is_scanning: bool = false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	multiplayer.peer_connected.connect(_on_peer_connected)
	multiplayer.peer_disconnected.connect(_on_peer_disconnected)
	multiplayer.connected_to_server.connect(_on_connected_to_server)
	multiplayer.connection_failed.connect(_on_connection_failed)
	multiplayer.server_disconnected.connect(_on_server_disconnected)


func _process(delta: float) -> void:
	if role == "host" and _udp_broadcaster != null and not is_connected_peer:
		_broadcast_timer -= delta
		if _broadcast_timer <= 0.0:
			_broadcast_timer = BROADCAST_INTERVAL
			_send_lan_beacon()

	if _is_scanning and _udp_listener != null:
		var changed: bool = false
		while _udp_listener.get_available_packet_count() > 0:
			var pkt: PackedByteArray = _udp_listener.get_packet()
			var sender_ip: String = _udp_listener.get_packet_ip()
			var msg: String = pkt.get_string_from_utf8()
			var parts: PackedStringArray = msg.split("|")
			if parts.size() >= 3 and parts[0] == DISCOVERY_MAGIC:
				var code_str: String = parts[1]
				var adv_ip: String = parts[2] if parts[2] != "" and parts[2] != "0.0.0.0" else sender_ip
				if adv_ip == "" or adv_ip == "127.0.0.1":
					adv_ip = sender_ip
				_discovered_rooms[adv_ip] = {
					"ip": adv_ip,
					"code": code_str,
					"seen_at": Time.get_ticks_msec() / 1000.0,
				}
				changed = true

		var now_s: float = Time.get_ticks_msec() / 1000.0
		var to_erase: Array[String] = []
		for ip_key in _discovered_rooms.keys():
			var entry: Dictionary = _discovered_rooms[ip_key]
			if now_s - float(entry["seen_at"]) > ROOM_EXPIRE_SEC:
				to_erase.append(str(ip_key))
		for k in to_erase:
			_discovered_rooms.erase(k)
			changed = true
		if changed:
			rooms_discovered_changed.emit(get_discovered_rooms())


func get_local_lan_ip() -> String:
	var candidates: PackedStringArray = IP.get_local_addresses()
	var fallback_ip: String = "127.0.0.1"
	for addr in candidates:
		if addr.contains(":"):
			continue
		if addr.begins_with("192.168.") or addr.begins_with("10.") or addr.begins_with("172."):
			return addr
		if addr != "127.0.0.1":
			fallback_ip = addr
	return fallback_ip


func ip_to_short_code(ip_addr: String) -> String:
	var octets: PackedStringArray = ip_addr.split(".")
	if octets.size() == 4:
		return "%s.%s" % [octets[2], octets[3]]
	return ip_addr


func resolve_address_input(raw_input: String) -> String:
	var trimmed: String = raw_input.strip_edges()
	if trimmed == "":
		return ""
	var parts: PackedStringArray = trimmed.split(".")
	if parts.size() == 4:
		return trimmed
	var local_octets: PackedStringArray = get_local_lan_ip().split(".")
	if local_octets.size() == 4:
		if parts.size() == 2:
			return "%s.%s.%s.%s" % [local_octets[0], local_octets[1], parts[0], parts[1]]
		if parts.size() == 1 and trimmed.is_valid_int():
			return "%s.%s.%s.%s" % [local_octets[0], local_octets[1], local_octets[2], trimmed]
	return trimmed


func get_discovered_rooms() -> Array:
	var list: Array = []
	for k in _discovered_rooms.keys():
		list.append(_discovered_rooms[k])
	return list


func create_host_room() -> bool:
	disconnect_all(true)
	_enet = ENetMultiplayerPeer.new()
	var err: Error = _enet.create_server(GameConfig.COOP_PORT, 1)
	if err != OK:
		status_changed.emit("solo", "error", "")
		return false
	multiplayer.multiplayer_peer = _enet
	role = "host"
	is_connected_peer = false
	host_ip = get_local_lan_ip()
	room_code = ip_to_short_code(host_ip)

	_udp_broadcaster = PacketPeerUDP.new()
	_udp_broadcaster.set_broadcast_enabled(true)
	_udp_broadcaster.set_dest_address("255.255.255.255", GameConfig.COOP_DISCOVERY_PORT)
	_broadcast_timer = 0.05
	status_changed.emit("host", "waiting", room_code)
	return true


func start_lan_scan() -> void:
	stop_lan_scan()
	_discovered_rooms.clear()
	_udp_listener = PacketPeerUDP.new()
	var err: Error = _udp_listener.bind(GameConfig.COOP_DISCOVERY_PORT, "*")
	_is_scanning = (err == OK)
	rooms_discovered_changed.emit([])


func stop_lan_scan() -> void:
	_is_scanning = false
	if _udp_listener != null:
		_udp_listener.close()
		_udp_listener = null


func join_host_room(address_or_code: String) -> bool:
	var target_ip: String = resolve_address_input(address_or_code)
	if target_ip == "":
		status_changed.emit("solo", "error", "")
		return false
	disconnect_all(true)
	_enet = ENetMultiplayerPeer.new()
	var err: Error = _enet.create_client(target_ip, GameConfig.COOP_PORT)
	if err != OK:
		status_changed.emit("solo", "error", "")
		return false
	multiplayer.multiplayer_peer = _enet
	role = "guest"
	host_ip = target_ip
	room_code = ip_to_short_code(target_ip)
	is_connected_peer = false
	status_changed.emit("guest", "connecting", target_ip)
	return true


func disconnect_all(silent: bool = false) -> void:
	stop_lan_scan()
	if _udp_broadcaster != null:
		_udp_broadcaster.close()
		_udp_broadcaster = null
	if _enet != null:
		_enet.close()
		_enet = null
	multiplayer.multiplayer_peer = null
	var was_connected: bool = is_connected_peer
	role = "solo"
	is_connected_peer = false
	remote_peer_id = 0
	room_code = ""
	if not silent and was_connected:
		peer_disconnected_graceful.emit()
	status_changed.emit("solo", "idle", "")


func _send_lan_beacon() -> void:
	if _udp_broadcaster == null:
		return
	var payload: String = "%s|%s|%s" % [DISCOVERY_MAGIC, room_code, host_ip]
	_udp_broadcaster.put_packet(payload.to_utf8_buffer())


func _on_peer_connected(id: int) -> void:
	if role == "host":
		remote_peer_id = id
		is_connected_peer = true
		if _udp_broadcaster != null:
			_udp_broadcaster.close()
			_udp_broadcaster = null
		status_changed.emit("host", "connected", room_code)
		send_loadout(host_loadout)


func _on_peer_disconnected(id: int) -> void:
	if id == remote_peer_id or role == "host":
		is_connected_peer = false
		remote_peer_id = 0
		peer_disconnected_graceful.emit()


func _on_connected_to_server() -> void:
	if role == "guest":
		stop_lan_scan()
		is_connected_peer = true
		remote_peer_id = 1
		status_changed.emit("guest", "connected", room_code)
		send_loadout(guest_loadout)


func _on_connection_failed() -> void:
	disconnect_all(true)
	status_changed.emit("solo", "error", "")


func _on_server_disconnected() -> void:
	is_connected_peer = false
	remote_peer_id = 0
	peer_disconnected_graceful.emit()


func is_coop_host() -> bool:
	return role == "host" and is_connected_peer


func is_coop_guest() -> bool:
	return role == "guest" and is_connected_peer


func is_coop_active() -> bool:
	return is_connected_peer and (role == "host" or role == "guest")


# --- Typed RPCs ---

func send_loadout(loadout: Dictionary) -> void:
	if role == "host":
		host_loadout = loadout.duplicate()
	elif role == "guest":
		guest_loadout = loadout.duplicate()
	if is_coop_active() and remote_peer_id > 0:
		rpc_id(remote_peer_id, "_rpc_loadout", loadout)


@rpc("any_peer", "reliable")
func _rpc_loadout(loadout: Dictionary) -> void:
	if role == "host":
		guest_loadout = loadout.duplicate()
	else:
		host_loadout = loadout.duplicate()
	peer_loadout_received.emit(loadout)


func send_start_run(config: Dictionary) -> void:
	if is_coop_host() and remote_peer_id > 0:
		rpc_id(remote_peer_id, "_rpc_start_run", config)


@rpc("authority", "reliable")
func _rpc_start_run(config: Dictionary) -> void:
	run_start_received.emit(config)


func send_world_snapshot(snapshot: Dictionary) -> void:
	if is_coop_host() and remote_peer_id > 0:
		rpc_id(remote_peer_id, "_rpc_world_snapshot", snapshot)


@rpc("authority", "unreliable_ordered")
func _rpc_world_snapshot(snapshot: Dictionary) -> void:
	snapshot_received.emit(snapshot)


func send_guest_input(input_data: Dictionary) -> void:
	if is_coop_guest():
		rpc_id(1, "_rpc_guest_input", input_data)


@rpc("any_peer", "unreliable_ordered")
func _rpc_guest_input(input_data: Dictionary) -> void:
	guest_input_received.emit(input_data)


func send_net_event(event_data: Dictionary) -> void:
	if is_coop_host() and remote_peer_id > 0:
		rpc_id(remote_peer_id, "_rpc_net_event", event_data)


@rpc("authority", "reliable")
func _rpc_net_event(event_data: Dictionary) -> void:
	net_event_received.emit(event_data)


func send_shop_sync(shop_data: Dictionary) -> void:
	if is_coop_host() and remote_peer_id > 0:
		rpc_id(remote_peer_id, "_rpc_shop_sync", shop_data)


@rpc("authority", "reliable")
func _rpc_shop_sync(shop_data: Dictionary) -> void:
	shop_sync_received.emit(shop_data)


func send_shop_action(action_data: Dictionary) -> void:
	if is_coop_guest():
		rpc_id(1, "_rpc_shop_action", action_data)


@rpc("any_peer", "reliable")
func _rpc_shop_action(action_data: Dictionary) -> void:
	shop_action_received.emit(action_data)
