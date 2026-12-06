# ADR 0003 · Offline strategy

- Status: Accepted (2026-12-02, Carter)
- Closes: T-00.01.05, decision O1

## Decision
Online first. Full offline editing (local database + sync) waits until M6.

## Why
- Carter plays in person with a laptop, usually on home Wi-Fi.
- Local-first sync (PowerSync, ElectricSQL, Replicache) adds cost to every feature and makes server-side secret filtering harder.

## Until M6
A read cache (service worker) keeps pages already opened readable if Wi-Fi drops mid-session. Planned for M2, the table cockpit.
