/**
 * GENERADO por scripts/generar-tipos.mjs a partir del esquema de Supabase. No editar a mano:
 * ejecute `npm run types:supabase` cuando cambie supabase/schema.sql.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      anamnesis: {
        Row: {
          id: string
          paciente_id: string
          antecedentes_medicos: string | null
          alergias: string | null
          medicamentos_actuales: string | null
          antecedentes_odontologicos: string | null
          created_at: string
          updated_at: string
          fecha: string
          tipo: string
          motivo: string | null
          registrado_por: string | null
        }
        Insert: {
          id?: string
          paciente_id: string
          antecedentes_medicos?: string | null
          alergias?: string | null
          medicamentos_actuales?: string | null
          antecedentes_odontologicos?: string | null
          created_at?: string
          updated_at?: string
          fecha?: string
          tipo?: string
          motivo?: string | null
          registrado_por?: string | null
        }
        Update: {
          id?: string
          paciente_id?: string
          antecedentes_medicos?: string | null
          alergias?: string | null
          medicamentos_actuales?: string | null
          antecedentes_odontologicos?: string | null
          created_at?: string
          updated_at?: string
          fecha?: string
          tipo?: string
          motivo?: string | null
          registrado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "anamnesis_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: true
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "anamnesis_tipo_fkey"
            columns: ["tipo"]
            isOneToOne: false
            referencedRelation: "tipos_cita"
            referencedColumns: ["codigo"]
          },
          {
            foreignKeyName: "anamnesis_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          }
        ]
      }
      archivos_paciente: {
        Row: {
          id: string
          paciente_id: string
          nombre: string
          descripcion: string | null
          ruta: string
          mime: string
          tamano: number
          subido_por: string
          created_at: string
          updated_at: string
          anotaciones: Json
          atencion_id: string | null
          examen_id: string | null
        }
        Insert: {
          id?: string
          paciente_id: string
          nombre: string
          descripcion?: string | null
          ruta: string
          mime: string
          tamano: number
          subido_por?: string
          created_at?: string
          updated_at?: string
          anotaciones: Json
          atencion_id?: string | null
          examen_id?: string | null
        }
        Update: {
          id?: string
          paciente_id?: string
          nombre?: string
          descripcion?: string | null
          ruta?: string
          mime?: string
          tamano?: number
          subido_por?: string
          created_at?: string
          updated_at?: string
          anotaciones?: Json
          atencion_id?: string | null
          examen_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "archivos_paciente_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "archivos_paciente_subido_por_fkey"
            columns: ["subido_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "archivos_paciente_atencion_id_fkey"
            columns: ["atencion_id"]
            isOneToOne: false
            referencedRelation: "atenciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "archivos_paciente_examen_id_fkey"
            columns: ["examen_id"]
            isOneToOne: false
            referencedRelation: "examenes_auxiliares"
            referencedColumns: ["id"]
          }
        ]
      }
      atenciones: {
        Row: {
          id: string
          episodio_id: string
          odontologo_id: string
          cita_id: string | null
          fecha: string
          motivo_consulta: string
          enfermedad_actual: string | null
          examen_clinico: string | null
          observaciones: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          episodio_id: string
          odontologo_id?: string
          cita_id?: string | null
          fecha?: string
          motivo_consulta: string
          enfermedad_actual?: string | null
          examen_clinico?: string | null
          observaciones?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          episodio_id?: string
          odontologo_id?: string
          cita_id?: string | null
          fecha?: string
          motivo_consulta?: string
          enfermedad_actual?: string | null
          examen_clinico?: string | null
          observaciones?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atenciones_episodio_id_fkey"
            columns: ["episodio_id"]
            isOneToOne: false
            referencedRelation: "episodios_tratamiento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atenciones_odontologo_id_fkey"
            columns: ["odontologo_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atenciones_cita_id_fkey"
            columns: ["cita_id"]
            isOneToOne: false
            referencedRelation: "citas"
            referencedColumns: ["id"]
          }
        ]
      }
      auditoria: {
        Row: {
          id: number
          fecha: string
          tabla: string
          registro_id: string | null
          operacion: string
          usuario_id: string | null
          usuario_rol: string | null
          datos_anteriores: Json | null
          datos_nuevos: Json | null
        }
        Insert: {
          id?: never
          fecha?: string
          tabla: string
          registro_id?: string | null
          operacion: string
          usuario_id?: string | null
          usuario_rol?: string | null
          datos_anteriores?: Json | null
          datos_nuevos?: Json | null
        }
        Update: {
          id?: never
          fecha?: string
          tabla?: string
          registro_id?: string | null
          operacion?: string
          usuario_id?: string | null
          usuario_rol?: string | null
          datos_anteriores?: Json | null
          datos_nuevos?: Json | null
        }
        Relationships: []
      }
      bloqueos_agenda: {
        Row: {
          id: string
          odontologo_id: string
          fecha: string
          hora_inicio: string
          hora_fin: string
          motivo: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          odontologo_id: string
          fecha: string
          hora_inicio: string
          hora_fin: string
          motivo?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          odontologo_id?: string
          fecha?: string
          hora_inicio?: string
          hora_fin?: string
          motivo?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bloqueos_agenda_odontologo_id_fkey"
            columns: ["odontologo_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bloqueos_agenda_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          }
        ]
      }
      catalogo_hallazgos_nts: {
        Row: {
          codigo: string
          sigla: string | null
          nombre: string
          categoria: string
          nivel: string
          regla_color: string
          requiere_rango: boolean
          representacion: string
          created_at: string
          updated_at: string
        }
        Insert: {
          codigo: string
          sigla?: string | null
          nombre: string
          categoria: string
          nivel: string
          regla_color: string
          requiere_rango?: boolean
          representacion: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          codigo?: string
          sigla?: string | null
          nombre?: string
          categoria?: string
          nivel?: string
          regla_color?: string
          requiere_rango?: boolean
          representacion?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      catalogo_piezas_fdi: {
        Row: {
          codigo: number
          denticion: string
          arcada: string
          cuadrante: number
          posicion: number
        }
        Insert: {
          codigo: number
          denticion: string
          arcada: string
          cuadrante: number
          posicion: number
        }
        Update: {
          codigo?: number
          denticion?: string
          arcada?: string
          cuadrante?: number
          posicion?: number
        }
        Relationships: []
      }
      citas: {
        Row: {
          id: string
          paciente_id: string
          odontologo_id: string
          fecha: string
          hora_inicio: string
          duracion_min: number
          motivo: string
          estado: string
          reprogramada_de: string | null
          recordatorio_enviado_en: string | null
          observaciones: string | null
          created_by: string | null
          created_at: string
          updated_at: string
          tipo: string
        }
        Insert: {
          id?: string
          paciente_id: string
          odontologo_id: string
          fecha: string
          hora_inicio: string
          duracion_min?: number
          motivo: string
          estado?: string
          reprogramada_de?: string | null
          recordatorio_enviado_en?: string | null
          observaciones?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          tipo?: string
        }
        Update: {
          id?: string
          paciente_id?: string
          odontologo_id?: string
          fecha?: string
          hora_inicio?: string
          duracion_min?: number
          motivo?: string
          estado?: string
          reprogramada_de?: string | null
          recordatorio_enviado_en?: string | null
          observaciones?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "citas_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citas_odontologo_id_fkey"
            columns: ["odontologo_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citas_reprogramada_de_fkey"
            columns: ["reprogramada_de"]
            isOneToOne: false
            referencedRelation: "citas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citas_tipo_fkey"
            columns: ["tipo"]
            isOneToOne: false
            referencedRelation: "tipos_cita"
            referencedColumns: ["codigo"]
          }
        ]
      }
      configuracion_centro: {
        Row: {
          id: number
          razon_social: string
          nombre_comercial: string | null
          ruc: string | null
          direccion: string | null
          ciudad: string | null
          telefono: string | null
          correo: string | null
          logo_path: string | null
          firma_path: string | null
          firma_nombre: string | null
          firma_cop: string | null
          horario: Json
          duracion_cita_defecto: number
          mensaje_pie_recibo: string | null
          created_at: string
          updated_at: string
          permisos: Json
        }
        Insert: {
          id?: number
          razon_social?: string
          nombre_comercial?: string | null
          ruc?: string | null
          direccion?: string | null
          ciudad?: string | null
          telefono?: string | null
          correo?: string | null
          logo_path?: string | null
          firma_path?: string | null
          firma_nombre?: string | null
          firma_cop?: string | null
          horario: Json
          duracion_cita_defecto?: number
          mensaje_pie_recibo?: string | null
          created_at?: string
          updated_at?: string
          permisos: Json
        }
        Update: {
          id?: number
          razon_social?: string
          nombre_comercial?: string | null
          ruc?: string | null
          direccion?: string | null
          ciudad?: string | null
          telefono?: string | null
          correo?: string | null
          logo_path?: string | null
          firma_path?: string | null
          firma_nombre?: string | null
          firma_cop?: string | null
          horario?: Json
          duracion_cita_defecto?: number
          mensaje_pie_recibo?: string | null
          created_at?: string
          updated_at?: string
          permisos?: Json
        }
        Relationships: []
      }
      diagnosticos: {
        Row: {
          id: string
          atencion_id: string
          pieza_fdi: number | null
          cie10: string | null
          descripcion: string
          tipo: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          atencion_id: string
          pieza_fdi?: number | null
          cie10?: string | null
          descripcion: string
          tipo?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          atencion_id?: string
          pieza_fdi?: number | null
          cie10?: string | null
          descripcion?: string
          tipo?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosticos_atencion_id_fkey"
            columns: ["atencion_id"]
            isOneToOne: false
            referencedRelation: "atenciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosticos_pieza_fdi_fkey"
            columns: ["pieza_fdi"]
            isOneToOne: false
            referencedRelation: "catalogo_piezas_fdi"
            referencedColumns: ["codigo"]
          }
        ]
      }
      episodios_tratamiento: {
        Row: {
          id: string
          paciente_id: string
          estado: string
          fecha_inicio: string
          fecha_cierre: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          paciente_id: string
          estado?: string
          fecha_inicio?: string
          fecha_cierre?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          paciente_id?: string
          estado?: string
          fecha_inicio?: string
          fecha_cierre?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "episodios_tratamiento_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          }
        ]
      }
      examen_auxiliar_piezas: {
        Row: {
          id: string
          examen_id: string
          pieza_fdi: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          examen_id: string
          pieza_fdi: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          examen_id?: string
          pieza_fdi?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "examen_auxiliar_piezas_examen_id_fkey"
            columns: ["examen_id"]
            isOneToOne: false
            referencedRelation: "examenes_auxiliares"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "examen_auxiliar_piezas_pieza_fdi_fkey"
            columns: ["pieza_fdi"]
            isOneToOne: false
            referencedRelation: "catalogo_piezas_fdi"
            referencedColumns: ["codigo"]
          }
        ]
      }
      examenes_auxiliares: {
        Row: {
          id: string
          atencion_id: string
          tipo: string
          descripcion: string
          estado: string
          fecha_indicacion: string
          archivo_path: string | null
          archivo_nombre: string | null
          archivo_mime: string | null
          informe: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          atencion_id: string
          tipo: string
          descripcion: string
          estado?: string
          fecha_indicacion?: string
          archivo_path?: string | null
          archivo_nombre?: string | null
          archivo_mime?: string | null
          informe?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          atencion_id?: string
          tipo?: string
          descripcion?: string
          estado?: string
          fecha_indicacion?: string
          archivo_path?: string | null
          archivo_nombre?: string | null
          archivo_mime?: string | null
          informe?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "examenes_auxiliares_atencion_id_fkey"
            columns: ["atencion_id"]
            isOneToOne: false
            referencedRelation: "atenciones"
            referencedColumns: ["id"]
          }
        ]
      }
      gastos: {
        Row: {
          id: string
          fecha: string
          concepto: string
          categoria: string | null
          monto: number
          medio_pago: string | null
          observacion: string | null
          anulado: boolean
          motivo_anulacion: string | null
          registrado_por: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          fecha?: string
          concepto: string
          categoria?: string | null
          monto: number
          medio_pago?: string | null
          observacion?: string | null
          anulado?: boolean
          motivo_anulacion?: string | null
          registrado_por?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          fecha?: string
          concepto?: string
          categoria?: string | null
          monto?: number
          medio_pago?: string | null
          observacion?: string | null
          anulado?: boolean
          motivo_anulacion?: string | null
          registrado_por?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gastos_medio_pago_fkey"
            columns: ["medio_pago"]
            isOneToOne: false
            referencedRelation: "metodos_pago"
            referencedColumns: ["codigo"]
          },
          {
            foreignKeyName: "gastos_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          }
        ]
      }
      metodos_pago: {
        Row: {
          codigo: string
          nombre: string
          activo: boolean
          orden: number
          created_at: string
          updated_at: string
        }
        Insert: {
          codigo: string
          nombre: string
          activo?: boolean
          orden?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          codigo?: string
          nombre?: string
          activo?: boolean
          orden?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      odontograma_hallazgos: {
        Row: {
          id: string
          odontograma_id: string
          pieza_fdi: number
          pieza_fdi_fin: number | null
          superficies: string[]
          zona: string | null
          codigo_nts: string
          estado: string
          color: string
          descripcion: string | null
          plan_detalle_id: string | null
          fecha: string
          autor_id: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          odontograma_id: string
          pieza_fdi: number
          pieza_fdi_fin?: number | null
          superficies: string[]
          zona?: string | null
          codigo_nts: string
          estado: string
          color: string
          descripcion?: string | null
          plan_detalle_id?: string | null
          fecha?: string
          autor_id?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          odontograma_id?: string
          pieza_fdi?: number
          pieza_fdi_fin?: number | null
          superficies?: string[]
          zona?: string | null
          codigo_nts?: string
          estado?: string
          color?: string
          descripcion?: string | null
          plan_detalle_id?: string | null
          fecha?: string
          autor_id?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "odontograma_hallazgos_odontograma_id_fkey"
            columns: ["odontograma_id"]
            isOneToOne: false
            referencedRelation: "odontogramas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "odontograma_hallazgos_pieza_fdi_fkey"
            columns: ["pieza_fdi"]
            isOneToOne: false
            referencedRelation: "catalogo_piezas_fdi"
            referencedColumns: ["codigo"]
          },
          {
            foreignKeyName: "odontograma_hallazgos_pieza_fdi_fin_fkey"
            columns: ["pieza_fdi_fin"]
            isOneToOne: false
            referencedRelation: "catalogo_piezas_fdi"
            referencedColumns: ["codigo"]
          },
          {
            foreignKeyName: "odontograma_hallazgos_codigo_nts_fkey"
            columns: ["codigo_nts"]
            isOneToOne: false
            referencedRelation: "catalogo_hallazgos_nts"
            referencedColumns: ["codigo"]
          },
          {
            foreignKeyName: "odontograma_hallazgos_plan_detalle_id_fkey"
            columns: ["plan_detalle_id"]
            isOneToOne: false
            referencedRelation: "plan_tratamiento_detalle"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "odontograma_hallazgos_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          }
        ]
      }
      odontogramas: {
        Row: {
          id: string
          episodio_id: string
          tipo: string
          estado: string
          firmado_por: string | null
          firmado_en: string | null
          especificaciones: string | null
          observaciones: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          episodio_id: string
          tipo: string
          estado?: string
          firmado_por?: string | null
          firmado_en?: string | null
          especificaciones?: string | null
          observaciones?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          episodio_id?: string
          tipo?: string
          estado?: string
          firmado_por?: string | null
          firmado_en?: string | null
          especificaciones?: string | null
          observaciones?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "odontogramas_episodio_id_fkey"
            columns: ["episodio_id"]
            isOneToOne: false
            referencedRelation: "episodios_tratamiento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "odontogramas_firmado_por_fkey"
            columns: ["firmado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          }
        ]
      }
      pacientes: {
        Row: {
          id: string
          dni: string
          nombres: string
          apellido_paterno: string
          apellido_materno: string | null
          fecha_nacimiento: string
          sexo: string
          direccion: string | null
          celular: string | null
          correo: string | null
          activo: boolean
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          dni: string
          nombres: string
          apellido_paterno: string
          apellido_materno?: string | null
          fecha_nacimiento: string
          sexo: string
          direccion?: string | null
          celular?: string | null
          correo?: string | null
          activo?: boolean
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          dni?: string
          nombres?: string
          apellido_paterno?: string
          apellido_materno?: string | null
          fecha_nacimiento?: string
          sexo?: string
          direccion?: string | null
          celular?: string | null
          correo?: string | null
          activo?: boolean
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pacientes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          }
        ]
      }
      pagos: {
        Row: {
          id: string
          numero_recibo: number
          paciente_id: string
          plan_id: string | null
          cita_id: string | null
          monto: number
          fecha: string
          medio_pago: string
          observacion: string | null
          anulado: boolean
          motivo_anulacion: string | null
          registrado_por: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          numero_recibo?: never
          paciente_id: string
          plan_id?: string | null
          cita_id?: string | null
          monto: number
          fecha?: string
          medio_pago: string
          observacion?: string | null
          anulado?: boolean
          motivo_anulacion?: string | null
          registrado_por?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          numero_recibo?: never
          paciente_id?: string
          plan_id?: string | null
          cita_id?: string | null
          monto?: number
          fecha?: string
          medio_pago?: string
          observacion?: string | null
          anulado?: boolean
          motivo_anulacion?: string | null
          registrado_por?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pagos_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "pacientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "planes_tratamiento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_cita_id_fkey"
            columns: ["cita_id"]
            isOneToOne: false
            referencedRelation: "citas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_medio_pago_fkey"
            columns: ["medio_pago"]
            isOneToOne: false
            referencedRelation: "metodos_pago"
            referencedColumns: ["codigo"]
          },
          {
            foreignKeyName: "pagos_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          }
        ]
      }
      perfiles: {
        Row: {
          id: string
          nombres: string
          apellidos: string
          rol: string
          cop: string | null
          activo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          nombres: string
          apellidos: string
          rol?: string
          cop?: string | null
          activo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          nombres?: string
          apellidos?: string
          rol?: string
          cop?: string | null
          activo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      plan_tratamiento_detalle: {
        Row: {
          id: string
          plan_id: string
          diagnostico_id: string | null
          procedimiento: string
          pieza_fdi: number | null
          superficies: string[]
          costo: number
          estado: string
          fecha_culminacion: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          plan_id: string
          diagnostico_id?: string | null
          procedimiento: string
          pieza_fdi?: number | null
          superficies: string[]
          costo: number
          estado?: string
          fecha_culminacion?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          plan_id?: string
          diagnostico_id?: string | null
          procedimiento?: string
          pieza_fdi?: number | null
          superficies?: string[]
          costo?: number
          estado?: string
          fecha_culminacion?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_tratamiento_detalle_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "planes_tratamiento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_tratamiento_detalle_diagnostico_id_fkey"
            columns: ["diagnostico_id"]
            isOneToOne: false
            referencedRelation: "diagnosticos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_tratamiento_detalle_pieza_fdi_fkey"
            columns: ["pieza_fdi"]
            isOneToOne: false
            referencedRelation: "catalogo_piezas_fdi"
            referencedColumns: ["codigo"]
          }
        ]
      }
      planes_tratamiento: {
        Row: {
          id: string
          episodio_id: string
          estado: string
          fecha: string
          observaciones: string | null
          created_at: string
          updated_at: string
          es_ortodoncia: boolean
          mensualidad: number | null
          fase: string
        }
        Insert: {
          id?: string
          episodio_id: string
          estado?: string
          fecha?: string
          observaciones?: string | null
          created_at?: string
          updated_at?: string
          es_ortodoncia?: boolean
          mensualidad?: number | null
          fase?: string
        }
        Update: {
          id?: string
          episodio_id?: string
          estado?: string
          fecha?: string
          observaciones?: string | null
          created_at?: string
          updated_at?: string
          es_ortodoncia?: boolean
          mensualidad?: number | null
          fase?: string
        }
        Relationships: [
          {
            foreignKeyName: "planes_tratamiento_episodio_id_fkey"
            columns: ["episodio_id"]
            isOneToOne: true
            referencedRelation: "episodios_tratamiento"
            referencedColumns: ["id"]
          }
        ]
      }
      receta_detalle: {
        Row: {
          id: string
          receta_id: string
          medicamento: string
          dosis: string
          frecuencia: string
          duracion: string
          indicaciones: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          receta_id: string
          medicamento: string
          dosis: string
          frecuencia: string
          duracion: string
          indicaciones?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          receta_id?: string
          medicamento?: string
          dosis?: string
          frecuencia?: string
          duracion?: string
          indicaciones?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "receta_detalle_receta_id_fkey"
            columns: ["receta_id"]
            isOneToOne: false
            referencedRelation: "recetas"
            referencedColumns: ["id"]
          }
        ]
      }
      recetas: {
        Row: {
          id: string
          atencion_id: string
          odontologo_id: string
          fecha: string
          indicaciones_generales: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          atencion_id: string
          odontologo_id?: string
          fecha?: string
          indicaciones_generales?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          atencion_id?: string
          odontologo_id?: string
          fecha?: string
          indicaciones_generales?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recetas_atencion_id_fkey"
            columns: ["atencion_id"]
            isOneToOne: false
            referencedRelation: "atenciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recetas_odontologo_id_fkey"
            columns: ["odontologo_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          }
        ]
      }
      tipos_cita: {
        Row: {
          codigo: string
          nombre: string
          cobra: boolean
          color: string
          icono: string
          activo: boolean
          orden: number
          created_at: string
          updated_at: string
        }
        Insert: {
          codigo: string
          nombre: string
          cobra?: boolean
          color?: string
          icono?: string
          activo?: boolean
          orden?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          codigo?: string
          nombre?: string
          cobra?: boolean
          color?: string
          icono?: string
          activo?: boolean
          orden?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      tratamientos: {
        Row: {
          id: string
          nombre: string
          precio: number
          duracion_min: number | null
          activo: boolean
          created_at: string
          updated_at: string
          color: string
        }
        Insert: {
          id?: string
          nombre: string
          precio: number
          duracion_min?: number | null
          activo?: boolean
          created_at?: string
          updated_at?: string
          color?: string
        }
        Update: {
          id?: string
          nombre?: string
          precio?: number
          duracion_min?: number | null
          activo?: boolean
          created_at?: string
          updated_at?: string
          color?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_saldo_plan: {
        Row: {
          plan_id: string | null
          paciente_id: string | null
          episodio_id: string | null
          estado: string | null
          presupuesto: number | null
          pagado: number | null
          saldo: number | null
        }
        Relationships: []
      }
      v_saldo_paciente: {
        Row: {
          paciente_id: string | null
          presupuesto: number | null
          pagado: number | null
          saldo: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      rol_actual: {
        Args: never
        Returns: string
      }
      crear_examen: {
        Args: {
          p_atencion: string
          p_descripcion: string
          p_piezas: number[]
          p_tipo: string
        }
        Returns: string
      }
      crear_receta: {
        Args: {
          p_atencion: string
          p_indicaciones: string
          p_items: Json
        }
        Returns: string
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type TablasPublicas = Database["public"]["Tables"]
export type Tables<T extends keyof TablasPublicas> = TablasPublicas[T]["Row"]
export type TablesInsert<T extends keyof TablasPublicas> = TablasPublicas[T]["Insert"]
export type TablesUpdate<T extends keyof TablasPublicas> = TablasPublicas[T]["Update"]
