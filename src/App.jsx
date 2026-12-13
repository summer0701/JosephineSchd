import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import KakaoBrowserPrompt from "./components/KakaoBrowserPrompt";
import Navigation from "./components/Navigation";
import Home from "./pages/Home";
import DemoLecture from "./pages/DemoLecture";
import Materials from "./pages/Materials";
import Admin from "./pages/Admin";
import ScheduleDetail from "./pages/ScheduleDetail";
import Login from "./pages/Login";
import Flashcards from "./pages/Flashcards";
import GrowthStats from "./pages/GrowthStats";
import RecordingPlayback from "./pages/RecordingPlayback";
import { hasValidLoginSession } from "./utils/loginSession";
import "./App.css";
import {Homework,Conversation} from "./pages/Conversation";
import "./styles/lesson.css";

function ProtectedLayout() {
  const isLoggedIn = hasValidLoginSession();
  const location = useLocation();

  if (!isLoggedIn) {
    return <Navigate to="/" replace />;
  }

  if (location.pathname === "/home") {
    return <Homework />;
  }

  if(location.pathname === "/conversation") return <Conversation />;
  if (location.pathname === "/recording-playback") return <RecordingPlayback />;
  if (location.pathname === "/flashcards") {
    return (
      <>
        <Navigation />
        <Flashcards />
      </>
    );
  }

  if (location.pathname === "/growth-stats") {
    return (
      <>
        <Navigation />
        <GrowthStats />
      </>
    );
  }

  if (location.pathname === "/demo-lecture") {
    return (
      <>
        <Navigation />
        <DemoLecture />
      </>
    );
  }

  return (
    <div className="app-container">
      <header className="header">
        <h1 className="title">조세핀의 다락방</h1>
        <p className="subtitle">세상으로부터 조용히 떨어진 영어 강의 시간</p>
      </header>

      <Navigation />

      <Routes>
        <Route path="schedule" element={<Home />} />
        <Route path="demo-lecture" element={<DemoLecture />} />
        <Route path="materials" element={<Materials />} />
        <Route path="growth-stats" element={<GrowthStats />} />
        <Route path="schedule/:scheduleIndex" element={<ScheduleDetail />} />
      </Routes>
    </div>
  );
}

function App() {
  return (
    <Router basename="/JosephineSchd">
      <KakaoBrowserPrompt />
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/admin" element={<Admin />} />
        {process.env.NODE_ENV === "development" && (
          <Route path="/recording-preview" element={<RecordingPlayback sample={{
            src: require("./assets/recording-sample.mp3"),
            name: "영어 말하기 연습 · 예시 녹음",
          }} />} />
        )}
        <Route path="/*" element={<ProtectedLayout />} />
      </Routes>
    </Router>
  );
}

export default App;
