import React from "react";
import { createRoot } from "react-dom/client";
import Game from "./Game.jsx";
import ClimbTest from "./ClimbTest.jsx";

const climb = /[?&]climb\b/.test(window.location?.search ?? "") || document.documentElement.dataset.page === "climb";   // the night climb's test page (ClimbTest.jsx); every other address is the game

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {climb ? <ClimbTest /> : <Game />}
  </React.StrictMode>
);
