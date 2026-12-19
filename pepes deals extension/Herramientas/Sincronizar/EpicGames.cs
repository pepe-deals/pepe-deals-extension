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
