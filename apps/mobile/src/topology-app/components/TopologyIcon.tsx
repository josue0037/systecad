import React from "react";
import { Battery, Building2, Cable, CircuitBoard, Database, HardDrive, Network, Package, Radio, Router, Satellite, Server, Shield, TowerControl, Wifi, Wrench, Zap } from "lucide-react-native";

const icons = { battery: Battery, building: Building2, cable: Cable, circuit: CircuitBoard, database: Database, device: HardDrive, network: Network, package: Package, radio: Radio, router: Router, satellite: Satellite, server: Server, shield: Shield, tower: TowerControl, wifi: Wifi, wrench: Wrench, energy: Zap };

const legacy: Record<string, keyof typeof icons> = {
  "⚡": "energy", "📡": "radio", "🌐": "network", "🔌": "cable", "🔋": "battery", "🔧": "wrench", "🖧": "network", "📶": "wifi", "🗼": "tower", "🗄️": "server", "📦": "package", "🏢": "building", "💾": "database", "🛰️": "satellite", "🔒": "shield",
};

export type TopologyIconName = keyof typeof icons;

export function TopologyIcon({ name, size = 20, color = "#334155" }: { name?: string; size?: number; color?: string }) {
  const key = name && name in icons ? name as TopologyIconName : legacy[name ?? ""] ?? "device";
  const Icon = icons[key];
  return <Icon size={size} color={color} strokeWidth={1.8} />;
}
