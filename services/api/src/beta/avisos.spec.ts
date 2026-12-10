import { BadRequestException } from '@nestjs/common';
import { leerFoto, MAXIMO_FOTO_BYTES } from './avisos.service';

const uri = (mime: string, bytes: number[]) =>
  `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;

describe('leerFoto', () => {
  it('acepta JPG, PNG y WebP con su firma real', () => {
    expect(
      leerFoto(
        uri('image/jpeg', [0xff, 0xd8, ...new Array<number>(20).fill(0)]),
      ).mime,
    ).toBe('image/jpeg');
    expect(
      leerFoto(
        uri('image/png', [
          0x89,
          0x50,
          0x4e,
          0x47,
          ...new Array<number>(20).fill(0),
        ]),
      ).mime,
    ).toBe('image/png');
    const webp = [
      ...Buffer.from('RIFF'),
      0,
      0,
      0,
      0,
      ...Buffer.from('WEBP'),
      0,
      0,
    ];
    expect(leerFoto(uri('image/webp', webp)).mime).toBe('image/webp');
  });

  it('rechaza lo que no es imagen, otro tipo o una foto muy grande', () => {
    expect(() =>
      leerFoto(uri('image/jpeg', new Array<number>(20).fill(1))),
    ).toThrow(BadRequestException);
    expect(() => leerFoto(uri('image/gif', [0xff, 0xd8]))).toThrow(
      BadRequestException,
    );
    expect(() => leerFoto('https://ejemplo.com/a.jpg')).toThrow(
      BadRequestException,
    );
    const grande = [
      0xff,
      0xd8,
      ...new Array<number>(MAXIMO_FOTO_BYTES).fill(0),
    ];
    try {
      leerFoto(uri('image/jpeg', grande));
      throw new Error('debió rechazarla');
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toEqual({
        ok: false,
        error: 'Una foto pesa demasiado.',
      });
    }
  });
});
