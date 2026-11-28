# Lulu

Lulu is a persistent personal-assistant foundation. It can integrate with Virtuoso when Virtuoso is running locally, otherwise it uses an explicit local fallback.

Memory and conversation history are stored in SQLite. Lulu records preferences as assistant-generated views and does not claim consciousness or human experiences.

## Public GitHub Pages chat

GitHub Pages cannot run the local Virtuoso runtime. For a $0 public option, see [`cloudflare-worker/README.md`](./cloudflare-worker/README.md) to deploy a Cloudflare Worker using its free Workers AI allowance. Public replies use Cloudflare-hosted Qwen 3.8 27B, not the local Qwen 2.5 3B model, and do not have Virtuoso's private memory, workspace, tools, or history. The free daily AI allowance is finite; requests stop when it is exhausted.

## Run

```powershell
dotnet run --project "C:\Scomputing\Lulu\Lulu.csproj" --urls http://127.0.0.1:5401
```
