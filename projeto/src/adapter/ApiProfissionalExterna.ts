export class ApiProfissionalExterna {
  constructor(private perfis: any[] = []) {}

  buscarProfissionais(filtros: any): any[] {
    if (!filtros?.habilidade) {
      return this.perfis;
    }
    return this.perfis.filter((perfil) => perfil.habilidades.some((h: any) => h.nome === filtros.habilidade));
  }

  obterPerfil(id: string): any {
    const perfil = this.perfis.find((p) => p.id === id);
    if (!perfil) {
      throw new Error(`Perfil ${id} nao encontrado`);
    }
    return perfil;
  }

  avaliarProfissional(id: string, nota: number): void {
    this.obterPerfil(id).notas.push(nota);
  }
}
