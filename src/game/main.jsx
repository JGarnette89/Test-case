import React from "react";
import { createRoot } from "react-dom/client";
import Game from "./Game.jsx";
import ClimbTest from "./ClimbTest.jsx";

const climb = /[?&]climb\b/.test(window.location?.search ?? "") || document.documentElement.dataset.page === "climb";   // the night climb's test page (ClimbTest.jsx); every other address is the game

const deep = /[?&]deep\b/.test(window.location?.search ?? "") || document.documentElement.dataset.page === "deep";   // the new look's test page

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {deep ? <ClimbTest deep /> : climb ? <ClimbTest /> : <Game />}
  </React.StrictMode>
);
