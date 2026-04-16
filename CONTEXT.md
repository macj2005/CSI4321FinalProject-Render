# Chess Networking App – Project Structure & Team Guide

## Overview

This project is a **real-time multiplayer chess platform** with the following features:

- Two players can connect and play chess live
- Spectators can watch games in real time
- Users can send messages in a live chat
- Optional **peer-to-peer (P2P)** mode for direct connections between players

Conceptually, this is similar to **Twitch for chess**, but focused on networking systems rather than UI polish.

---

## Core Architecture

The system uses a **hybrid networking model**:

### 1. Central Server Mode (Primary)
- Handles matchmaking, games, spectators, and chat
- Maintains **authoritative game state**
- Runs on a cloud-hosted server (required for project)

### 2. Peer-to-Peer Mode (Advanced Feature)
- Two players connect directly
- Lower latency, no central relay for moves
- Requires signaling (still likely via server)

---

## Project Structure

```text
chess-net/
├── Cargo.toml                # Workspace definition
├── crates/
│   ├── common/              # Shared types + protocol
│   ├── server/              # Main backend server
│   ├── client-cli/          # Simple client for testing/demo
│   └── p2p/                 # Peer-to-peer logic (later phase)

# Crate Breakdown
common/
├── Cargo.toml
└── src/
    ├── lib.rs
    ├── protocol/
    │   ├── messages.rs
    │   ├── codec.rs
    │   └── errors.rs
    └── model/
        ├── game.rs
        ├── move.rs
        ├── room.rs
        └── user.rs

server/
├── Cargo.toml
└── src/
    ├── main.rs
    ├── listener.rs
    ├── session.rs
    ├── router.rs
    ├── state/
    │   ├── app_state.rs
    │   ├── game_manager.rs
    │   ├── lobby.rs
    │   └── chat_manager.rs
    └── handlers/
        ├── game.rs
        ├── chat.rs
        ├── lobby.rs
        └── spectator.rs

client-cli/
├── Cargo.toml
└── src/
    ├── main.rs
    ├── network.rs
    ├── ui.rs
    └── commands.rs

p2p/
├── Cargo.toml
└── src/
    ├── lib.rs
    ├── signaling.rs
    ├── peer_session.rs
    └── nat.rs
