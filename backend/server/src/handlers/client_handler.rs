use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpStream;
use tokio::sync::mpsc;
use common::protocol::messages::{ClientMessage, ServerMessage};
use crate::state::app_state::SharedState;

async fn handle_client(stream: TcpStream, state: SharedState) -> anyhow::Result<()> {
    let (reader, mut writer) = stream.into_split();
    let mut lines = BufReader::new(reader).lines();

    // tx: sender, rx: receiver
    let (tx, mut rx) = mpsc::unbounded_channel::<ServerMessage>();

    let writer_task = tokio::spawn(async move {
       while let Some(msg) = rx.recv().await {
           let json = match serde_json::to_string(&msg) {
               Ok(json) => json,
               Err(e) => {
                   eprintln!("Failed to serialize server message: {e}");
                   continue;
               }
           };
           
           if writer.write_all(json.as_bytes()).await.is_err() {
               break;
           }
           
           if writer.write_all(b"\n").await.is_err() {
               break;
           }
       }
    });
    
    let mut current_user = None;
    
    while let Some(line) = lines.next_line().await? {
        let msg: ClientMessage = match serde_json::from_str(&line) {
            Ok(json) => json,
            Err(e) => {
                handlers::send_error();
                continue;
            }
        };
        
        match msg {
            
        }
    }
}