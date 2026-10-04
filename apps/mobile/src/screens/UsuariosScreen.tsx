import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import {
  Btn,
  Badge,
  DataTable,
  ErrorHint,
  Field,
  Loader,
  ModalForm,
  PageHeader,
  SelectPills,
  TableRow,
} from '../components/ui';
import { useUsuarios, useUsuarioMutations, Usuario } from '../api/resources';

const ROLES = ['ADMINISTRADOR', 'TECNICO_CAMPO'] as const;
const Estados = ['ACTIVO', 'INACTIVO'] as const;

const INITIAL_FORM = {
  nombre: '',
  email: '',
  password: '',
  rolId: '',
  estado: 'ACTIVO' as string,
};

export function UsuariosScreen() {
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Usuario | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: usuarios, isLoading, error } = useUsuarios();
  const { crear, actualizar } = useUsuarioMutations();

  // Los ids reales de rol salen de los usuarios existentes (el seed crea ambos)
  const rolAdmin =
    usuarios?.find((u) => u.rol?.nombre === 'ADMINISTRADOR')?.rolId ?? '';
  const rolTecnico =
    usuarios?.find((u) => u.rol?.nombre === 'TECNICO_CAMPO')?.rolId ?? '';

  const rolSeleccionado: string | null =
    form.rolId === rolAdmin
      ? 'ADMINISTRADOR'
      : form.rolId === rolTecnico
        ? 'TECNICO_CAMPO'
        : null;

  const openCrear = () => {
    setEditing(null);
    setForm({ ...INITIAL_FORM, rolId: rolTecnico });
    setFormError(null);
    setModalVisible(true);
  };

  const openEditar = (u: Usuario) => {
    setEditing(u);
    setForm({
      nombre: u.nombre,
      email: u.email,
      password: '',
      rolId: u.rolId,
      estado: u.estado,
    });
    setFormError(null);
    setModalVisible(true);
  };

  const guardar = async () => {
    if (!form.nombre.trim() || !form.email.trim() || !form.rolId) {
      setFormError('Nombre, correo y rol son obligatorios');
      return;
    }
    const payload: Record<string, unknown> = {
      nombre: form.nombre.trim(),
      email: form.email.trim(),
      rolId: form.rolId,
      estado: form.estado,
    };
    if (form.password) payload.password = form.password;
    else if (!editing) {
      setFormError('La contraseña es obligatoria al crear');
      return;
    }

    try {
      if (editing) {
        await actualizar.mutateAsync({ id: editing.id, data: payload });
      } else {
        await crear.mutateAsync(payload);
      }
      setModalVisible(false);
    } catch (e) {
      setFormError(
        e instanceof Error
          ? /email|unique/i.test(e.message)
            ? 'El correo ya está en uso'
            : e.message
          : 'Error al guardar',
      );
    }
  };

  return (
    <ScrollView>
      <PageHeader
        title="Usuarios"
        subtitle="Administradores y técnicos con acceso"
        actions={<Btn label="+ Nuevo usuario" onPress={openCrear} />}
      />

      {error ? <ErrorHint mensaje={error.message} /> : null}
      {isLoading ? (
        <Loader />
      ) : (
        <DataTable columnas={['Nombre', 'Correo', 'Rol', 'Estado']} columnaW={['26%', '34%', '20%', '20%']}>
          {(usuarios ?? []).map((u) => (
            <TableRow
              key={u.id}
              columnaW={['26%', '34%', '20%', '20%']}
              onPress={() => openEditar(u)}
            >
              <Text style={{ fontWeight: '600' }}>{u.nombre}</Text>
              <Text>{u.email}</Text>
              <Badge valor={u.rol?.nombre} />
              <Badge
                valor={u.estado}
                color={u.estado === 'ACTIVO' ? colors.success : colors.textMuted}
              />
            </TableRow>
          ))}
        </DataTable>
      )}

      <ModalForm
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={editing ? 'Editar usuario' : 'Nuevo usuario'}
        width={520}
      >
        {formError ? <ErrorHint mensaje={formError} /> : null}

        <Field
          label="Nombre completo *"
          value={form.nombre}
          onChangeText={(v) => setForm({ ...form, nombre: v })}
          placeholder="Juan Pérez"
        />
        <Field
          label="Correo *"
          value={form.email}
          onChangeText={(v) => setForm({ ...form, email: v })}
          placeholder="tecnico@compuzells.local"
          autoCapitalize="none"
        />
        <Field
          label={
            editing
              ? 'Contraseña (dejar vacía para no cambiar)'
              : 'Contraseña *'
          }
          value={form.password}
          onChangeText={(v) => setForm({ ...form, password: v })}
          secureTextEntry
          placeholder="••••••••"
        />

        <SelectPills
          label="Rol *"
          options={ROLES}
          value={rolSeleccionado as any}
          onChange={(v) =>
            setForm({
              ...form,
              rolId: v === 'ADMINISTRADOR' ? rolAdmin : rolTecnico,
            })
          }
        />

        <SelectPills
          label="Estado"
          options={Estados}
          value={form.estado as any}
          onChange={(v) => setForm({ ...form, estado: v })}
        />

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'flex-end',
            gap: spacing.sm,
            marginTop: spacing.lg,
          }}
        >
          <Btn label="Cancelar" variant="ghost" onPress={() => setModalVisible(false)} />
          <Btn
            label={editing ? 'Guardar cambios' : 'Crear usuario'}
            onPress={guardar}
            loading={crear.isPending || actualizar.isPending}
          />
        </View>
      </ModalForm>
    </ScrollView>
  );
}