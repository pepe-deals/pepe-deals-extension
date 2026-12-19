namespace Herramientas
{
	public class OpcionesUsuario
	{
		public string TokenUsuarioId { get; set; } = string.Empty;
		public string Divisa { get; set; } = "eu";
		public bool MostrarTiendasNoOficiales { get; set; } = false;
		public bool MostrarTiendasMarketplaces { get; set; } = false;
		public string Id { get; set; } = string.Empty;
		public string Avatar { get; set; } = string.Empty;
		public string Correo {  get; set; } = string.Empty;
		public bool SincronizarEpicAuto { get; set; } = false;
		public bool SincronizarAmazonAuto { get; set; } = false;
		public bool SincronizarEAAuto { get; set; } = false;
		public bool SincronizarBlizzardAuto { get; set; } = false;
		public bool NoticiasNotificaciones { get; set; } = false;
		public string NoticiasIdioma { get; set; } = "en";
	}
}
