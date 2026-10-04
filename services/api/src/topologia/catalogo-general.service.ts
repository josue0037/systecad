import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ModeloCatalogoGeneral } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { EntradaGeneralDto, ModeloGeneralDto } from './catalogo-general.dto';

const ICONS = new Set(['battery','building','cable','circuit','database','device','network','package','radio','router','satellite','server','shield','tower','wifi','wrench','energy']);
const text = (value?: string | null) => (value ?? '').trim().replace(/\s+/g, ' ');
const norm = (value?: string | null) => text(value).toLowerCase();
export function modelKey(value: Pick<ModeloGeneralDto, 'name' | 'brand' | 'model'>) {
  const brand = norm(value.brand), model = norm(value.model);
  return (brand && model ? ['model', brand, model] : ['name', norm(value.name), brand, model]).join('\x1f');
}
export function publicModel(m: ModeloCatalogoGeneral) {
  return { id: m.id, name: m.nombre, classificationId: m.clasificacionId, typeId: m.tipoId,
    brand: m.marca ?? undefined, model: m.modelo ?? undefined, icon: m.icono ?? undefined,
    photo: m.foto ?? undefined, manualUrl: m.urlManual ?? undefined,
    factorySpecs: { ports: m.puertos ?? undefined, voltage: m.voltaje ?? undefined } };
}
function icon(value?: string) {
  if (value && !ICONS.has(value)) throw new BadRequestException('Icono no válido');
  return value || null;
}
function validName(value: string) {
  if (!text(value) || /[\x00-\x1f]/.test(value)) throw new BadRequestException('Nombre no válido');
  return text(value);
}
export function validatePhoto(value?: string) {
  if (!value) return null;
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || value.length > 750000) throw new BadRequestException('La foto debe ser JPG, PNG o WebP y menor de 550 KB');
  const bytes = Buffer.from(match[2], 'base64');
  const valid = match[1] === 'jpeg' ? bytes.subarray(0,3).equals(Buffer.from([255,216,255]))
    : match[1] === 'png' ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP';
  if (!valid) throw new BadRequestException('El contenido de la foto no coincide con su formato');
  return value;
}

@Injectable()
export class CatalogoGeneralService {
  constructor(private readonly prisma: PrismaService) {}
  async obtener() {
    const [models, entries] = await Promise.all([
      this.prisma.modeloCatalogoGeneral.findMany({ orderBy: { nombre: 'asc' } }),
      this.prisma.entradaCatalogoGeneral.findMany({ orderBy: { nombre: 'asc' } }),
    ]);
    const entry = (e: typeof entries[number]) => ({ id: e.id, label: e.nombre, icon: e.icono ?? undefined });
    const byClass: Record<string, ReturnType<typeof entry>[]> = {};
    entries.filter(e => e.padreId).forEach(e => (byClass[e.padreId!] ??= []).push(entry(e)));
    return { deviceModels: Object.fromEntries(models.map(m => [m.id, publicModel(m)])),
      classifications: entries.filter(e => !e.padreId).map(entry), deviceTypesByClassification: byClass };
  }
  async guardarModelo(dto: ModeloGeneralDto, id?: string) {
    const name = validName(dto.name);
    if ([dto.brand, dto.model].some(v => v && /[\x00-\x1f]/.test(v))) throw new BadRequestException('Marca o modelo no válido');
    const type = await this.prisma.entradaCatalogoGeneral.findUnique({ where: { id: dto.typeId } });
    if (!type || type.padreId !== dto.classificationId) throw new BadRequestException('Selecciona un tipo de la categoría indicada');
    const manual = dto.manualUrl?.trim() || null;
    if (manual) {
      try { if (!['https:', 'http:'].includes(new URL(manual).protocol)) throw new Error(); }
      catch { throw new BadRequestException('El manual debe ser una URL HTTP o HTTPS válida'); }
    }
    const data = { clave: modelKey(dto), nombre: name, clasificacionId: dto.classificationId, tipoId: dto.typeId,
      marca: text(dto.brand) || null, modelo: text(dto.model) || null, puertos: text(dto.ports) || null,
      voltaje: text(dto.voltage) || null, icono: icon(dto.icon), urlManual: manual, foto: validatePhoto(dto.photo) };
    try {
      const saved = id ? await this.prisma.modeloCatalogoGeneral.update({ where: { id }, data })
        : await this.prisma.modeloCatalogoGeneral.create({ data });
      return publicModel(saved);
    } catch (error) { this.persistenceError(error); }
  }
  async guardarEntrada(dto: EntradaGeneralDto, id?: string) {
    const name = validName(dto.label), parentId = dto.parentId || null;
    if (parentId) {
      const parent = await this.prisma.entradaCatalogoGeneral.findUnique({ where: { id: parentId } });
      if (!parent || parent.padreId) throw new BadRequestException('Categoría no válida');
    }
    if (id) {
      const previous = await this.prisma.entradaCatalogoGeneral.findUnique({ where: { id } });
      if (!previous) throw new NotFoundException('Entrada no encontrada');
      if (previous.padreId !== parentId) throw new BadRequestException('No se puede cambiar la categoría de un tipo existente');
    }
    const data = { nombre: name, padreId: parentId, icono: icon(dto.icon),
      clave: (parentId ? ['type', parentId, norm(name)] : ['category', norm(name)]).join('\x1f') };
    try {
      const saved = id ? await this.prisma.entradaCatalogoGeneral.update({ where: { id }, data })
        : await this.prisma.entradaCatalogoGeneral.create({ data });
      return { id: saved.id, label: saved.nombre, icon: saved.icono ?? undefined, parentId: saved.padreId };
    } catch (error) { this.persistenceError(error); }
  }
  private persistenceError(error: unknown): never {
    const code = (error as { code?: string }).code;
    if (code === 'P2002') throw new ConflictException('Ya existe en el catálogo. Edita la definición existente.');
    if (code === 'P2025') throw new NotFoundException('Elemento no encontrado');
    throw error;
  }
}
