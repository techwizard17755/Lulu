# Lulu

Lulu is a persistent personal-assistant foundation. It can integrate with Virtuoso when Virtuoso is running locally, otherwise it uses an explicit local fallback.

Memory and conversation history are stored in SQLite. Lulu records preferences as assistant-generated views and does not claim consciousness or human experiences.

## Run

```powershell
dotnet run --project "C:\Scomputing\Lulu\Lulu.csproj" --urls http://127.0.0.1:5401
```
