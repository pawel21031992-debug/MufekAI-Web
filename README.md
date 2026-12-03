# MufekAI Web

Przeglądarkowa wersja testowa projektu MufekAI. Strona działa jako statyczna aplikacja — bez serwera aplikacyjnego, backendu, kluczy API i procesu budowania.

## Uruchomienie przez GitHub Pages

W repozytorium wybierz **Settings → Pages**:
1. W sekcji **Build and deployment** wybierz **Deploy from a branch**.
2. Jako branch wybierz `main`.
3. Jako folder wybierz `/ (root)`.
4. Zapisz ustawienia.

Po zakończeniu publikacji strona będzie dostępna pod adresem:

`https://pawel21031992-debug.github.io/MufekAI-Web/`

Publikacja statycznych plików nie wymaga GitHub Actions.

## Funkcje

- polski interfejs rozmowy testowej;
- rozpoznawanie podstawowych intencji i prostych sekwencji poleceń;
- lokalna pamięć przeglądarki z edycją i usuwaniem wpisów;
- wyszukiwanie wpisów, analiza dat i wykrywanie sprzecznych faktów;
- diagnostyka planu i żądań wymagających potwierdzenia;
- mikrofon i synteza mowy, jeśli obsługuje je przeglądarka.

## Ważne ograniczenia

To demonstrator reguł JavaScript, a nie pełny model AI. Nie uruchamia Qwen, Vosk ani kodu aplikacji Android, nie wykonuje poleceń urządzenia i nie synchronizuje pamięci z APK. Dane pamięci są przechowywane lokalnie w pamięci przeglądarki na danym urządzeniu.

Nie wpisuj tutaj haseł, tokenów ani innych poufnych danych. Repozytorium jest publiczne, a kod strony jest widoczny dla wszystkich.
