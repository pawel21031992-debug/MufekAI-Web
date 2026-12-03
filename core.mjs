const MAX_COMMAND = 2000;
const MAX_MEMORIES = 100;
const MAX_MEMORY_CHARS = 500;

export function normalize(value) {
  return String(value ?? "").toLocaleLowerCase("pl-PL").replaceAll("ł", "l").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}\s?]/gu, " ")
    .replace(/\s+/g, " ").trim();
}

export function classify(rawText) {
  const normalized = normalize(String(rawText ?? "").trim().slice(0, 1000));
  if (!normalized) return { type: "UNKNOWN", normalizedText: "", requiresConfirmation: false };
  const starts = (values) => values.some((value) => normalized.startsWith(value));
  let type = "CONVERSATION";
  if (starts(["szukaj w pamieci ", "znajdz w pamieci ", "wyszukaj w pamieci ", "co pamietasz o "])) type = "MEMORY_SEARCH";
  else if (starts(["zapamietaj ", "zapisz w pamieci ", "dodaj do pamieci "])) type = "MEMORY_WRITE";
  else if (starts(["wlacz ", "wylacz ", "ustaw ", "otworz ", "zamknij ", "uruchom ", "zatrzymaj ", "polacz ", "rozlacz ", "zadzwon ", "wyslij ", "usun ", "zainstaluj "])) type = "DEVICE_ACTION";
  else if (starts(["kto ", "co ", "jak ", "dlaczego ", "ile ", "gdzie ", "kiedy ", "czy ", "sprawdz ", "oblicz ", "wyjasnij ", "znajdz "]) || normalized.endsWith("?")) type = "INFORMATION";
  else if (normalized.length < 2) type = "UNKNOWN";
  return { type, normalizedText: normalized, requiresConfirmation: type === "DEVICE_ACTION" };
}

function taskSteps(rawTask) {
  return String(rawTask ?? "").trim().slice(0, 2000).replace(/,?\s+nast[eę]pnie\s+/gi, "\n")
    .replace(/,?\s+a potem\s+/gi, "\n").replace(/,?\s+potem\s+/gi, "\n")
    .split(/[\r\n;]+/).map((part) => part.trim()).filter(Boolean).slice(0, 5)
    .map((text, index) => ({ index: index + 1, text: normalize(text), intent: classify(text).type }));
}

function planTool(rawCommand) {
  const command = String(rawCommand ?? "").trim();
  const none = { type: "NONE", toolId: "", input: "", explanation: "" };
  if (!command) return none;
  if (command.length > 1000) return { ...none, type: "INVALID", explanation: "Polecenie jest zbyt długie. Skróć je i spróbuj ponownie." };
  const normalized = command.replace(/[.!?]+$/g, "").toLocaleLowerCase("pl-PL");
  const lists = new Set(["pokaż pamięć","pokaz pamiec","wyświetl pamięć","wyswietl pamiec","pokaż zapisaną pamięć","pokaz zapisana pamiec","wyświetl wpisy pamięci","wyswietl wpisy pamieci","co mam zapisane w pamięci","co mam zapisane w pamieci","jakie mam zapisane wspomnienia","co pamiętasz","co pamietasz","co wiesz o mnie","co wiesz o mnie?"]);
  const clears = new Set(["wyczyść pamięć","wyczysc pamiec","usuń całą pamięć","usun cala pamiec","wyczyść całą pamięć","wyczysc cala pamiec"]);
  if (lists.has(normalized)) return { type: "EXECUTE_READ", toolId: "memory.list", input: "", explanation: "Wyświetl wpisy lokalnej pamięci." };
  if (clears.has(normalized)) return { type: "REQUEST_CONFIRMATION", toolId: "memory.clear", input: "", explanation: "Wyczyszczenie całej lokalnej pamięci wymaga osobnego potwierdzenia." };
  const lower = command.toLocaleLowerCase("pl-PL");
  const searchPrefixes = ["szukaj w pamięci ","szukaj w pamieci ","znajdź w pamięci ","znajdz w pamieci ","wyszukaj w pamięci ","wyszukaj w pamieci ","co pamiętasz o ","co pamietasz o ","co pamiętasz na temat ","co pamietasz na temat ","opowiedz co pamiętasz o ","opowiedz co pamietasz o "];
  const searchPrefix = searchPrefixes.find((prefix) => lower.startsWith(prefix.toLocaleLowerCase("pl-PL")));
  if (searchPrefix) {
    const query = command.slice(searchPrefix.length).trim();
    if (query.length < 2 || query.length > 200) return { ...none, type: "INVALID", explanation: "Temat wyszukiwania musi mieć od 2 do 200 znaków." };
    return { type: "EXECUTE_READ", toolId: "memory.search", input: query, explanation: "Wyszukaj pasujące wpisy w lokalnej pamięci." };
  }
  const findPrefix = (items) => items.find((prefix) => lower.startsWith(prefix.toLocaleLowerCase("pl-PL")));
  const deletePrefix = findPrefix(["usuń z pamięci: ","usun z pamieci: ","usuń wspomnienie: ","usun wspomnienie: "]);
  if (deletePrefix) {
    const value = command.slice(deletePrefix.length).trim();
    if (value.length < 8 || value.length > 240) return { ...none, type: "INVALID", explanation: "Treść usuwanego wpisu musi mieć od 8 do 240 znaków. Niczego nie usunięto." };
    return { type: "REQUEST_CONFIRMATION", toolId: "memory.delete", input: value, explanation: "Usunięcie wymaga osobnego potwierdzenia." };
  }
  const updatePrefix = findPrefix(["zmień w pamięci: ","zmien w pamieci: ","zaktualizuj w pamięci: ","zaktualizuj w pamieci: "]);
  if (updatePrefix) {
    const value = command.slice(updatePrefix.length), marker = " => ", split = value.indexOf(marker);
    if (split < 0 || value.indexOf(marker, split + marker.length) >= 0) return { ...none, type: "INVALID", explanation: "Użyj formatu: zmień w pamięci: stara treść => nowa treść. Niczego nie zmieniono." };
    const oldText = value.slice(0, split).trim(), newText = value.slice(split + marker.length).trim();
    if ([oldText, newText].some((item) => item.length < 8 || item.length > 240)) return { ...none, type: "INVALID", explanation: "Stary i nowy wpis muszą mieć od 8 do 240 znaków. Niczego nie zmieniono." };
    return { type: "REQUEST_CONFIRMATION", toolId: "memory.update", input: JSON.stringify({ old: oldText, new: newText }), explanation: "Aktualizacja wymaga osobnego potwierdzenia." };
  }
  const writePrefix = findPrefix(["zapamiętaj ","zapamietaj ","zapisz w pamięci ","zapisz w pamieci ","dodaj do pamięci ","dodaj do pamieci "]);
  if (writePrefix) {
    const value = command.slice(writePrefix.length).trim();
    if (value.length < 8 || value.length > 240 || value.endsWith("?")) return { ...none, type: "INVALID", explanation: "Wpis musi mieć od 8 do 240 znaków i nie może być pytaniem. Niczego nie zapisano." };
    return { type: "REQUEST_CONFIRMATION", toolId: "memory.remember", input: value, explanation: "Zapis wymaga osobnej zgody użytkownika." };
  }
  return none;
}

function memoryRank(query, memories, limit = 8) {
  const ignored = new Set(["a","aby","albo","ale","bo","by","byc","co","czy","dla","do","i","ich","jak","jaki","jest","jezyk","jezyka","ma","mam","mi","mnie","moje","na","nad","nie","o","od","oraz","po","pod","sie","to","u","w","we","z","za","ze"]);
  const tokens = (value) => normalize(value).split(/[^\p{L}\p{N}]+/u).filter((item) => item.length >= 2);
  const queryTokens = [...new Set(tokens(query).filter((item) => !ignored.has(item)))];
  if (!queryTokens.length) return [];
  return memories.map((memory, index) => {
    const memoryTokens = tokens(memory);
    const matched = queryTokens.flatMap((queryToken) => {
      const candidate = memoryTokens.filter((memoryToken) => memoryToken === queryToken ||
        (Math.min(memoryToken.length, queryToken.length) >= 5 && (memoryToken.startsWith(queryToken) || queryToken.startsWith(memoryToken))))
        .sort((a, b) => b.length - a.length)[0];
      return candidate ? [{ queryToken, candidate }] : [];
    });
    if (!matched.length) return null;
    const coverage = matched.length / queryTokens.length;
    const precision = new Set(matched.map((item) => item.candidate)).size / Math.max(1, memoryTokens.length);
    const phraseBonus = normalize(memory).includes(normalize(query)) ? 0.35 : 0;
    return { memory, index, score: coverage * 2 + precision + phraseBonus };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.index - b.index).slice(0, Math.min(50, limit)).map((item) => item.memory);
}

// Wcześniejszy temat jest używany wyłącznie dla krótkich/anaforycznych pytań uzupełniających.
// Dzięki temu nowe, samodzielne pytanie nie dziedziczy przypadkowych wyników poprzedniej rozm.
export function isFollowUpQuery(query) {
  const value = normalize(query);
  if (!value) return false;

  // Krótkość sama w sobie nie oznacza kontynuacji poprzedniego tematu.
  // Samodzielne pytania nie mogą dziedziczyć kontekstu tylko dlatego, że są krótkie.
  const startsWithReference = /^(a|i|to|ten|ta|te|jego|jej|ich|nim|niej|tym|tego|tej|tych)\b/.test(value);
  const explicitAnaphora = /\b(jego|jej|nich|nim|niej|tym|tego|tej|tych|tamten|tamta|tamto)\b/.test(value);
  const ellipticalFollowUp = /^(a|i)\s+(jaki|jaka|jakie|jakiego|ktory|ktora|ktore|silnik|koszt|cena|data|termin)\b/.test(value);

  return startsWithReference || explicitAnaphora || ellipticalFollowUp;
}

export function rankWithConversation(query, history, memories, limit = 8) {
  const currentResults = memoryRank(query, memories, limit);
  if (!isFollowUpQuery(query)) return currentResults;

  const recentUserQueries = [...(history || [])].reverse()
    .filter((item) => typeof item === "string" && item.startsWith("Ty: "))
    .map((item) => item.slice(4).trim())
    .filter((item) => item && item !== query.trim())
    .slice(0, 3);

  // Dla pytania uzupełniającego najpierw przywróć temat rozmowy.
  // Bieżące słowa mogą być zbyt ogólne, np. samo „silnik”.
  const results = [];
  const seen = new Set();
  const maxResults = Math.min(50, limit);
  for (const candidate of [...recentUserQueries, query]) {
    for (const memory of memoryRank(candidate, memories, limit)) {
      if (!seen.has(memory)) {
        seen.add(memory);
        results.push(memory);
      }
      if (results.length >= maxResults) return results;
    }
  }
  return results;
}


// Format wpisu faktograficznego:
// FAKT|podmiot|atrybut|wartość|YYYY-MM-DD
// Data oznacza ostatnie potwierdzenie faktu, a nie automatyczną datę zapisu.
export function inspectMemory(memories, now = new Date()) {
  const facts = [];
  const invalidDates = [];
  for (const [index, raw] of memories.entries()) {
    const line = String(raw ?? "").trim();
    if (!line.startsWith("FAKT|")) continue;
    const parts = line.split("|").map((part) => part.trim());
    if (parts.length !== 5 || parts.slice(1, 4).some((part) => !part)) {
      invalidDates.push({ index, text: line, reason: "Nieprawidłowy format faktu." });
      continue;
    }
    const [tag, subject, attribute, value, date] = parts;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      invalidDates.push({ index, text: line, reason: "Data musi mieć format YYYY-MM-DD." });
      continue;
    }
    const parsedDate = new Date(date + "T00:00:00Z");
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
      invalidDates.push({ index, text: line, reason: "Data kalendarzowa nie istnieje." });
      continue;
    }
    const ageDays = Math.floor((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - parsedDate.getTime()) / 86400000);
    facts.push({ index, subject, attribute, value, date, ageDays,
      freshness: ageDays < 0 ? "DATA_Z_PRZYSZŁOŚCI" : ageDays > 365 ? "WYMAGA_WERYFIKACJI" : "AKTUALNOŚĆ_POTWIERDZONA" });
  }
  const groups = new Map();
  for (const fact of facts) {
    const key = normalize(fact.subject) + "|" + normalize(fact.attribute);
    const group = groups.get(key) || [];
    group.push(fact);
    groups.set(key, group);
  }
  const conflicts = [];
  for (const entries of groups.values()) {
    const distinct = new Set(entries.map((entry) => normalize(entry.value)));
    if (distinct.size > 1) {
      conflicts.push({ subject: entries[0].subject, attribute: entries[0].attribute,
        entries: [...entries].sort((a, b) => b.date.localeCompare(a.date)),
        resolution: "Wykryto różne wartości. Najnowsza data jest wskazówką, nie automatycznym nadpisaniem." });
    }
  }
  return { facts: facts.sort((a, b) => b.date.localeCompare(a.date)), conflicts, invalidDates,
    structuredFactCount: facts.length };
}

export function analyze(command, memories = [], history = [], now = new Date()) {
  const text = String(command ?? "").trim();
  if (!text) throw new Error("Wpisz polecenie do analizy.");
  if (text.length > MAX_COMMAND) throw new Error("Polecenie może mieć maksymalnie 2000 znaków.");
  if (memories.length > MAX_MEMORIES) throw new Error("Można testować maksymalnie 100 wpisów pamięci naraz.");
  if (memories.some((item) => !item.trim() || item.length > MAX_MEMORY_CHARS)) throw new Error("Każdy wpis pamięci musi mieć od 1 do 500 znaków.");
  const intent = classify(text), steps = taskSteps(text), intents = steps.map((step) => step.intent);
  const deviceAction = intents.includes("DEVICE_ACTION"), memoryWrite = intents.includes("MEMORY_WRITE"), memoryRead = intents.includes("MEMORY_SEARCH");
  const policy = deviceAction ? "DEVICE_TOOL_REQUIRED" : memoryWrite ? "MEMORY_WRITE_CONFIRMATION_REQUIRED" : memoryRead ? "MEMORY_READ_CANDIDATE" : intents.includes("INFORMATION") ? "ANALYZE_AND_ANSWER" : "ANSWER_ONLY";
  const notes = ["Plan deterministyczny; model opracowuje treść, nie wykonuje operacji."];
  if (steps.length > 1) notes.push("Zachowaj kolejność wszystkich kroków i sprawdź ich pokrycie.");
  if (deviceAction) notes.push("Działanie na urządzeniu wymaga dedykowanego narzędzia i potwierdzenia.");
  if (memoryWrite) notes.push("Zapis do pamięci wymaga jawnego potwierdzenia użytkownika.");
  if (memoryRead) notes.push("Można użyć zarejestrowanego narzędzia odczytu lokalnej pamięci.");
  return { intent: intent.type, normalized: intent.normalizedText, intentRequiresConfirmation: intent.requiresConfirmation,
    reasoningStatus: deviceAction ? "BLOCKED_DEVICE_ACTION" : "READY", policy, goal: text.slice(0, 2000), steps,
    requiresConfirmation: deviceAction || memoryWrite, notes, toolRequest: planTool(text),
    memoryMatches: rankWithConversation(text, history, memories, 8),
    memoryInspection: inspectMemory(memories, now), executionPerformed: false,
    engine: "Przeglądarkowy moduł testowy (JS); bez dostępu do funkcji Androida" };
}
