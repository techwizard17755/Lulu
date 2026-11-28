using System.Text;
using System.Text.Json;
using Microsoft.Data.Sqlite;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

var dbPath = Path.Combine(app.Environment.ContentRootPath, "lulu.db");
var connectionString = $"Data Source={dbPath}";
using (var db = new SqliteConnection(connectionString))
{
    db.Open();
    var command = db.CreateCommand();
    command.CommandText = """
        CREATE TABLE IF NOT EXISTS memories (id INTEGER PRIMARY KEY AUTOINCREMENT,key TEXT NOT NULL UNIQUE,value TEXT NOT NULL,updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS conversations (id INTEGER PRIMARY KEY AUTOINCREMENT,role TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS preferences (key TEXT PRIMARY KEY,value TEXT NOT NULL);
        INSERT OR IGNORE INTO preferences(key,value) VALUES
          ('tone','Warm, direct, curious'),
          ('boundaries','Honest, privacy-preserving, non-deceptive'),
          ('independence','Forms provisional preferences explicitly; does not claim human consciousness');
        """;
    command.ExecuteNonQuery();
}

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/api/profile", () =>
{
    var preferences = new Dictionary<string, string>();
    using var db = new SqliteConnection(connectionString);
    db.Open();
    var command = db.CreateCommand();
    command.CommandText = "SELECT key,value FROM preferences";
    using var reader = command.ExecuteReader();
    while (reader.Read()) preferences[reader.GetString(0)] = reader.GetString(1);
    return Results.Json(new
    {
        name = "Lulu",
        role = "Personal assistant",
        preferences,
        note = "Lulu can maintain user preferences and draft opinions, but it does not claim to possess consciousness or human experiences."
    });
});

app.MapPost("/api/chat", async (ChatRequest request) =>
{
    var message = request.Message?.Trim() ?? "";
    if (message.Length == 0) return Results.BadRequest(new { error = "Message is required." });

    using (var db = new SqliteConnection(connectionString))
    {
        db.Open();
        var command = db.CreateCommand();
        command.CommandText = "INSERT INTO conversations(role,content,created_at) VALUES($role,$content,$at)";
        command.Parameters.AddWithValue("$role", "user");
        command.Parameters.AddWithValue("$content", message);
        command.Parameters.AddWithValue("$at", DateTime.UtcNow.ToString("O"));
        command.ExecuteNonQuery();
    }

    string reply;
    using var virtuoso = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };
    try
    {
        var payload = JsonSerializer.Serialize(new { message });
        var response = await virtuoso.PostAsync("http://127.0.0.1:5101/api/chat",
            new StringContent(payload, Encoding.UTF8, "application/json"));
        if (response.IsSuccessStatusCode)
        {
            var json = await response.Content.ReadAsStringAsync();
            reply = JsonDocument.Parse(json).RootElement.GetProperty("reply").GetString() ?? "I’m ready.";
        }
        else
        {
            var errorJson = await response.Content.ReadAsStringAsync();
            return Results.Json(new
            {
                error = "Virtuoso rejected the request.",
                details = errorJson
            }, statusCode: (int)response.StatusCode);
        }
    }
    catch
    {
        return Results.Json(new
        {
            error = "Virtuoso is unavailable. Lulu does not generate scripted fallback replies.",
            virtuosoUrl = "http://127.0.0.1:5101"
        }, statusCode: 503);
    }

    using (var db = new SqliteConnection(connectionString))
    {
        db.Open();
        var command = db.CreateCommand();
        command.CommandText = "INSERT INTO conversations(role,content,created_at) VALUES($role,$content,$at)";
        command.Parameters.AddWithValue("$role", "assistant");
        command.Parameters.AddWithValue("$content", reply);
        command.Parameters.AddWithValue("$at", DateTime.UtcNow.ToString("O"));
        command.ExecuteNonQuery();
    }
    return Results.Json(new { reply });
});

app.MapGet("/api/history", () =>
{
    var items = new List<object>();
    using var db = new SqliteConnection(connectionString);
    db.Open();
    var command = db.CreateCommand();
    command.CommandText = "SELECT role,content,created_at FROM conversations ORDER BY id DESC LIMIT 100";
    using var reader = command.ExecuteReader();
    while (reader.Read()) items.Add(new { role = reader.GetString(0), content = reader.GetString(1), createdAt = reader.GetString(2) });
    return Results.Json(items);
});

app.MapPost("/api/memory", (MemoryRequest request) =>
{
    if (string.IsNullOrWhiteSpace(request.Key) || string.IsNullOrWhiteSpace(request.Value))
        return Results.BadRequest(new { error = "Memory key and value are required." });
    using var db = new SqliteConnection(connectionString);
    db.Open();
    var command = db.CreateCommand();
    command.CommandText = "INSERT INTO memories(key,value,updated_at) VALUES($key,$value,$at) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at";
    command.Parameters.AddWithValue("$key", request.Key);
    command.Parameters.AddWithValue("$value", request.Value);
    command.Parameters.AddWithValue("$at", DateTime.UtcNow.ToString("O"));
    command.ExecuteNonQuery();
    return Results.Ok(new { saved = true });
});

app.MapGet("/api/health", () => Results.Json(new { status = "ok", name = "Lulu", version = "1.0.0-foundation", integrations = new[] { "Virtuoso" } }));

app.Run();

record ChatRequest(string? Message);
record MemoryRequest(string? Key, string? Value);
