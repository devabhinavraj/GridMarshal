import { useEffect, useState, useCallback } from "react";
import Landing from "./Landing.jsx";
import Dashboard, { api } from "./Dashboard.jsx";

const isDashboardHash = () => window.location.hash === "#dashboard";

export default function App() {
  const [view, setView] = useState(() => (isDashboardHash() ? "dashboard" : "landing"));
  const [liveState, setLiveState] = useState(null);
  const [apiStatus, setApiStatus] = useState("checking");
  const [seeding, setSeeding] = useState(false);
  const [startWithDemo, setStartWithDemo] = useState(false);

  const probeApi = useCallback(() => {
    setApiStatus("checking");
    return api("/state")
      .then(data => {
        setLiveState(data);
        setApiStatus("online");
        return data;
      })
      .catch(() => {
        setApiStatus("offline");
        return null;
      });
  }, []);

  useEffect(() => {
    probeApi();
  }, [probeApi]);

  useEffect(() => {
    const onHash = () => {
      const next = isDashboardHash() ? "dashboard" : "landing";
      setView(next);
      if (next === "landing") probeApi();
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [probeApi]);

  const handleStartDashboard = async withDemo => {
    if (withDemo) {
      setSeeding(true);
      try {
        const seeded = await api("/seed", { method: "POST" });
        setLiveState(seeded);
        setApiStatus("online");
        setStartWithDemo(false);
      } catch {
        setStartWithDemo(true);
      } finally {
        setSeeding(false);
      }
    } else {
      setStartWithDemo(false);
      setLiveState(null);
    }
    if (window.location.hash !== "#dashboard") {
      window.location.hash = "dashboard";
    }
    setView("dashboard");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToLanding = () => {
    setStartWithDemo(false);
    if (window.location.hash) {
      window.history.pushState("", document.title, window.location.pathname + window.location.search);
    }
    setView("landing");
    probeApi();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (view === "dashboard") {
    return (
      <Dashboard
        initialData={liveState}
        startWithDemo={startWithDemo}
        onDemoConsumed={() => setStartWithDemo(false)}
        onBackToLanding={handleBackToLanding}
      />
    );
  }

  return (
    <Landing
      liveState={liveState}
      apiStatus={apiStatus}
      onStartDashboard={handleStartDashboard}
      seeding={seeding}
    />
  );
}
