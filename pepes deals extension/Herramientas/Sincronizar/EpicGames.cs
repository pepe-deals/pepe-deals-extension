#nullable disable

using Microsoft.AspNetCore.Components.WebAssembly.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Herramientas.Sincronizar
{
	public static class EpicGames
	{
		public static string urlCodigo = "https://www.epicgames.com/id/api/redirect?clientId=34a02cf8f4414e29b15921876da36f9a&responseType=code";
		public static string urlLogin = "https://www.epicgames.com/id/login?redirectUrl=" + Uri.EscapeDataString(urlCodigo);
		public static string urlLibreria = "https://library-service.live.use1a.on.epicgames.com/library/api/public/items?includeMetadata=true";

		public class EpicCodigoRespuesta
		{
			[JsonPropertyName("authorizationCode")]
			public string AuthorizationCode { get; set; }
		}

		public static async Task<string> SacarCodigo()
		{
			HttpRequestMessage peticion = new HttpRequestMessage(HttpMethod.Get, urlCodigo);
			peticion.SetBrowserRequestCredentials(BrowserRequestCredentials.Include);

			HttpResponseMessage respuesta = await new HttpClient().SendAsync(peticion);
			EpicCodigoRespuesta json = await respuesta.Content.ReadFromJsonAsync<EpicCodigoRespuesta>();

			return json?.AuthorizationCode;
		}

		public static async Task<string> CanjearCodigo(string codigo)
		{
			using HttpRequestMessage peticion = new HttpRequestMessage(HttpMethod.Post, "https://account-public-service-prod.ol.epicgames.com/account/api/oauth/token");

			// Credenciales públicas del launcher de Epic
			string basic = Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes("34a02cf8f4414e29b15921876da36f9a:daafbccc737745039dffe53d94fc76cf"));
			peticion.Headers.Authorization = new AuthenticationHeaderValue("Basic", basic);

			peticion.Content = new FormUrlEncodedContent(new Dictionary<string, string>
			{
				{ "grant_type", "authorization_code" },
				{ "code", codigo },
				{ "token_type", "eg1" }
			});

			using HttpClient cliente = new HttpClient();
			using HttpResponseMessage respuesta = await cliente.SendAsync(peticion);

			if (respuesta.IsSuccessStatusCode == false)
			{
				return null;
			}

			JsonElement json = await respuesta.Content.ReadFromJsonAsync<JsonElement>();

			return json.GetProperty("access_token").GetString();
		}

		public static async Task<int> Importar(string codigo, string tokenUsuario)
		{
			try
			{
				string tokenEpic = await CanjearCodigo(codigo);
				if (string.IsNullOrEmpty(tokenEpic)) return -1;

				using HttpClient cliente = new HttpClient();
				cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokenEpic);

				List<EpicLibreriaJuego> registros = new();
				string cursor = null;

				do
				{
					string url = cursor == null ? urlLibreria : $"{urlLibreria}&cursor={cursor}";
					var respuesta = await cliente.GetFromJsonAsync<EpicLibreriaRespuesta>(url);
					registros.AddRange(respuesta.Records);
					cursor = respuesta.ResponseMetadata?.NextCursor;
				}
				while (string.IsNullOrEmpty(cursor) == false);

				if (registros.Count > 0)
				{
					using HttpClient web = new HttpClient();
					var envio = await web.PostAsJsonAsync("https://pepe.deals/api/epic/importar",
						new { Token = tokenUsuario, Juegos = registros });

					if (envio.IsSuccessStatusCode == false) return -1;
				}

				return registros.Count;
			}
			catch
			{
				return -1;
			}
		}

		public class EpicLibreriaRespuesta
		{
			[JsonPropertyName("responseMetadata")]
			public EpicResponseMetadata ResponseMetadata { get; set; }

			[JsonPropertyName("records")]
			public List<EpicLibreriaJuego> Records { get; set; }
		}

		public class EpicResponseMetadata
		{
			[JsonPropertyName("nextCursor")]
			public string NextCursor { get; set; }

			[JsonPropertyName("stateToken")]
			public string StateToken { get; set; }
		}

		public class EpicLibreriaJuego
		{
			[JsonPropertyName("appName")]
			public string AppName { get; set; }

			[JsonPropertyName("namespace")]
			public string Namespace { get; set; }

			[JsonPropertyName("catalogItemId")]
			public string CatalogItemId { get; set; }
		}
	}
}
