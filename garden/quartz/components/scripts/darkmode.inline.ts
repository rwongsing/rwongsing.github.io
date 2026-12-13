const currentTheme = localStorage.getItem("theme") ?? "light"
document.documentElement.setAttribute("saved-theme", currentTheme)

const emitThemeChangeEvent = (theme: "light" | "dark") => {
  const event: CustomEventMap["themechange"] = new CustomEvent("themechange", {
    detail: { theme },
  })
  document.dispatchEvent(event)
}

document.addEventListener("nav", () => {
  const switchTheme = () => {
    const newTheme =
      document.documentElement.getAttribute("saved-theme") === "dark" ? "light" : "dark"
    document.documentElement.setAttribute("saved-theme", newTheme)
    localStorage.setItem("theme", newTheme)
    emitThemeChangeEvent(newTheme)
  }

  for (const darkmodeButton of document.getElementsByClassName("darkmode")) {
    const button = darkmodeButton as HTMLButtonElement
    const updatePressed = () =>
      button.setAttribute("aria-pressed", String(document.documentElement.getAttribute("saved-theme") === "dark"))
    updatePressed()
    button.addEventListener("click", switchTheme)
    document.addEventListener("themechange", updatePressed)
    window.addCleanup(() => {
      button.removeEventListener("click", switchTheme)
      document.removeEventListener("themechange", updatePressed)
    })
  }

})
