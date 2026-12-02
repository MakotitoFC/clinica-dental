-- Permite eliminar pacientes (administración y odontólogo). La historia clínica queda protegida:
-- citas, episodios, odontogramas y pagos referencian al paciente con `on delete restrict`,
-- así que solo se pueden borrar fichas sin historial. La anamnesis (cascade) se borra con la ficha.
-- La auditoría registra la eliminación con los datos anteriores.
create policy pacientes_eliminar on public.pacientes for delete to authenticated
  using ((select public.rol_actual()) in ('administracion','odontologo'));
