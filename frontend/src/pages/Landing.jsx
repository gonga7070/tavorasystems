import { useEffect } from "react";
import { Link } from "react-router-dom";
import { TOKENS } from "@/lib/api";
import { Store, ConciergeBell } from "lucide-react";

const entries = [
  { to: "/restaurant/login", icon: Store, title: "Restaurant Menu", text: "Sign in with your Restaurant ID.", id: "landing-restaurant-link" },
  { to: "/desk", icon: ConciergeBell, title: "Dashboard", text: "Staff screen that shows every order and request from your tables, live.", id: "landing-desk-link" },
];

export default function Landing() {
  useEffect(() => {
    Object.values(TOKENS).forEach((k) => localStorage.removeItem(k));
    sessionStorage.removeItem("undo_signout");
  }, []);
  return (
    <div className="min-h-screen bg-[var(--paper)] grid place-items-center p-6">
      <div className="w-full max-w-3xl">
        <h1 className="font-semibold text-3xl">Akron Platform</h1>
        <p className="text-[var(--muted)] mt-1">Restaurant service requests</p>
        <div className="mt-8 grid md:grid-cols-2 gap-4">
          {entries.map((e) => (
            <Link key={e.to} to={e.to} data-testid={e.id} className="rounded-xl border border-[var(--line)] bg-white p-6 hover:border-[var(--ink)] transition-colors">
              <e.icon className="h-6 w-6" />
              <div className="font-semibold text-lg mt-4">{e.title}</div>
              <p className="text-sm text-[var(--muted)] mt-1">{e.text}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
