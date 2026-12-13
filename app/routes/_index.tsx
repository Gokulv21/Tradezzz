import TradingDashboard from "@/components/trading-dashboard";

export function meta() {
  return [{ title: "Tradezzz | Trading intelligence" }, { name: "description", content: "Your Indian market trading workspace." }];
}

export default function HomeRoute() {
  return <TradingDashboard />;
}
