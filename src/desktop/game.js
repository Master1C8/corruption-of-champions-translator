window.VNRevivalGameConfig = Object.freeze({
  id: "coc1",
  title: "Corruption of Champions",
  shortTitle: "CoC1",
  translatorName: "CoC1 Translator",
  siteSlug: "corruption-of-champions",
  storageNamespace: "coc1-translator",
  cacheDatabase: "coc1-translator-cache",
  sourceLanguage: "en"
});

window.VNRevivalGameAdapter = Object.freeze({
  contractVersion: 2,
  privateSelectors: ["#player", "#status"],
  categorySelectors: {
    story: '[data-flash-kind="story"]',
    control: '[data-flash-kind="control"]',
    tooltip: '[data-flash-kind="tooltip"]'
  },
  contextSelectors: ["[data-flash-kind]"],
  translateWithoutIntersection(element) {
    return !!element.closest("[data-flash-kind]");
  },
  hasSourceText(value, core) {
    return core.hasEnglishText(value);
  }
});
