namespace Herramientas
{
	public class OpcionesUsuario
	{
		public string TokenUsuarioId { get; set; } = string.Empty;
		public string Divisa { get; set; } = "eu";
		public bool MostrarTiendasNoOficiales { get; set; } = true;
		public bool MostrarTiendasMarketplaces { get; set; } = true;
		public string Id { get; set; } = string.Empty;
		public string Avatar { get; set; } = string.Empty;
		public string Correo {  get; set; } = string.Empty;
	}
}
