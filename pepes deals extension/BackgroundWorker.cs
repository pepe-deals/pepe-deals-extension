using Blazor.BrowserExtension;
using Herramientas;
using System.Text.Json;
using WebExtensions.Net.Alarms;
using WebExtensions.Net.Notifications;
using WebExtensions.Net.Runtime;

namespace pepes_deals_extension
{
    public partial class BackgroundWorker : BackgroundWorkerBase
    {
		[BackgroundWorkerMain]
		public override async void Main()
		{
			WebExtensions.Runtime.OnInstalled.AddListener(OnInstalled);
			WebExtensions.Runtime.OnStartup.AddListener(CrearAlarma);
			WebExtensions.Alarms.OnAlarm.AddListener(OnAlarma);
			WebExtensions.Notifications.OnClicked.AddListener(OnNotificacion);
		}


		async Task OnInstalled(OnInstalledEventCallbackDetails detalles)
		{
			await CrearAlarma();

			if (detalles.Reason == OnInstalledReason.Install)
			{
				var url = WebExtensions.Runtime.GetURL("welcome.html");
				await WebExtensions.Tabs.Create(new() { Url = url });
			}
		}

		public async Task<string> Escuchando()
        {
            var mensaje = WebExtensions.Runtime.OnMessage;

            if (mensaje.AdditionalData != null)
            {
                string accion = mensaje.AdditionalData["action"]?.ToString() ?? string.Empty;

                if (accion == "ObtenerHtml")
                {
					string enlace = mensaje.AdditionalData["enlace"]?.ToString() ?? string.Empty;

                    if (string.IsNullOrEmpty(enlace) == false && enlace.StartsWith("https://pepe.deals/extension/") == true)
                    {
						return await Herramientas.Decompiladores.Estandar(enlace);
					}
				}
			}

            return string.Empty;
		}

		#region Epic Games Actualizar

		async Task OnAlarma(Alarm alarma)
		{
			Console.WriteLine($"OnAlarma: {alarma.Name}");

			try
			{
				if (alarma.Name == "epic") await SincronizarEpic();
			}
			catch (Exception ex)
			{
				Console.WriteLine(ex.ToString());
			}
		}

		async Task OnNotificacion(string id)
		{
			if (id == "epicFallo") await WebExtensions.Runtime.OpenOptionsPage();
		}

		private async Task CrearAlarma()
		{
			// Si ya existe no la recreo, para no reiniciar el contador
			if (await WebExtensions.Alarms.Get("epic") == null)
			{
				await WebExtensions.Alarms.Create("epic", new() { DelayInMinutes = 1, PeriodInMinutes = 360 });
			}
		}

		private async Task<DateTimeOffset> LeerFecha(string clave)
		{
			var resultado = await WebExtensions.Storage.Local.Get(clave);
			return resultado.TryGetProperty(clave, out var valor) ? valor.GetDateTimeOffset() : DateTimeOffset.MinValue;
		}

		private async Task SincronizarEpic()
		{
			var resultado = await WebExtensions.Storage.Local.Get("preferenciasUsuario");
			if (resultado.TryGetProperty("preferenciasUsuario", out var valor) == false) return;

			var opciones = valor.Deserialize<OpcionesUsuario>(new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
			if (opciones?.SincronizarEpicAuto != true || string.IsNullOrEmpty(opciones.TokenUsuarioId)) return;

			var ahora = DateTimeOffset.UtcNow;
			if (ahora - await LeerFecha("epicUltimaSync") < TimeSpan.FromDays(7)) return;
			if (ahora - await LeerFecha("epicUltimoIntento") < TimeSpan.FromDays(1)) return;

			await WebExtensions.Storage.Local.Set(new { epicUltimoIntento = ahora });

			string codigo = await Herramientas.Sincronizar.EpicGames.SacarCodigo();
			int total = string.IsNullOrEmpty(codigo) ? -1 : await Herramientas.Sincronizar.EpicGames.Importar(codigo, opciones.TokenUsuarioId);

			if (total >= 0)
			{
				await WebExtensions.Storage.Local.Set(new { epicUltimaSync = ahora });

				await WebExtensions.Notifications.Create("epicExito", new()
				{
					Type = TemplateType.Basic,
					IconUrl = WebExtensions.Runtime.GetURL("favicon.png"),
					Title = "pepe.deals",
					Message = "exito" //WebExtensions.I18n.GetMessage("String45")
				});
			}
			else
			{
				await WebExtensions.Notifications.Create("epicFallo", new()
				{
					Type = TemplateType.Basic,
					IconUrl = WebExtensions.Runtime.GetURL("favicon.png"),
					Title = "pepe.deals",
					Message = "fallo" //WebExtensions.I18n.GetMessage("String45")
				});
			}
		}

		#endregion
	}
}
