use tokio::sync::mpsc;
use common::protocol::messages::ServerMessage;

pub fn send_error(tx: &mpsc::UnboundedSender<ServerMessage>, message: &str) {
    let _ = tx.send(ServerMessage::Error {
        message: message.to_string(),
    });
}