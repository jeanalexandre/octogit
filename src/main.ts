import { mount } from "svelte";
import "./app.css";
import App from "./App.svelte";
import { installContextMenu } from "./lib/contextMenu";

if (import.meta.env.MODE === "web") {
  await import("./web-bridge");
}

installContextMenu();
mount(App, { target: document.getElementById("app")! });
