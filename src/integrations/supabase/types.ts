export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      bot_status: {
        Row: {
          id: number
          last_seen: string
          online: boolean
        }
        Insert: {
          id?: number
          last_seen?: string
          online?: boolean
        }
        Update: {
          id?: number
          last_seen?: string
          online?: boolean
        }
        Relationships: []
      }
      creator_code_redemptions: {
        Row: {
          code_id: string
          expires_at: string
          id: string
          redeemed_at: string
          user_id: string
        }
        Insert: {
          code_id: string
          expires_at?: string
          id?: string
          redeemed_at?: string
          user_id: string
        }
        Update: {
          code_id?: string
          expires_at?: string
          id?: string
          redeemed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_code_redemptions_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "creator_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_code_redemptions_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "creator_leaderboard"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_codes: {
        Row: {
          active: boolean
          code: string
          created_at: string
          display_name: string
          fee_share: number
          id: string
          owner_user_id: string | null
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          display_name: string
          fee_share?: number
          id?: string
          owner_user_id?: string | null
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          display_name?: string
          fee_share?: number
          id?: string
          owner_user_id?: string | null
        }
        Relationships: []
      }
      creator_earnings: {
        Row: {
          amount: number
          code_id: string
          created_at: string
          game: string | null
          id: string
          source_user_id: string | null
        }
        Insert: {
          amount?: number
          code_id: string
          created_at?: string
          game?: string | null
          id?: string
          source_user_id?: string | null
        }
        Update: {
          amount?: number
          code_id?: string
          created_at?: string
          game?: string | null
          id?: string
          source_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creator_earnings_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "creator_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_earnings_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "creator_leaderboard"
            referencedColumns: ["id"]
          },
        ]
      }
      game_lobbies: {
        Row: {
          created_at: string
          game: string
          host_id: string
          id: string
          match_id: string | null
          max_players: number
          stake: number
          status: string
          title: string
          updated_at: string
          winner_id: string | null
        }
        Insert: {
          created_at?: string
          game: string
          host_id: string
          id?: string
          match_id?: string | null
          max_players?: number
          stake?: number
          status?: string
          title?: string
          updated_at?: string
          winner_id?: string | null
        }
        Update: {
          created_at?: string
          game?: string
          host_id?: string
          id?: string
          match_id?: string | null
          max_players?: number
          stake?: number
          status?: string
          title?: string
          updated_at?: string
          winner_id?: string | null
        }
        Relationships: []
      }
      game_states: {
        Row: {
          created_at: string
          current_turn: string | null
          game: string
          id: string
          lobby_id: string
          state: Json
          status: string
          updated_at: string
          winner_id: string | null
        }
        Insert: {
          created_at?: string
          current_turn?: string | null
          game: string
          id?: string
          lobby_id: string
          state?: Json
          status?: string
          updated_at?: string
          winner_id?: string | null
        }
        Update: {
          created_at?: string
          current_turn?: string | null
          game?: string
          id?: string
          lobby_id?: string
          state?: Json
          status?: string
          updated_at?: string
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "game_states_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: true
            referencedRelation: "game_lobbies"
            referencedColumns: ["id"]
          },
        ]
      }
      game_wins: {
        Row: {
          created_at: string
          fee: number
          game: string
          id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          fee?: number
          game: string
          id?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          fee?: number
          game?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      lobby_players: {
        Row: {
          id: string
          joined_at: string
          lobby_id: string
          ready: boolean
          slot: number
          user_id: string
        }
        Insert: {
          id?: string
          joined_at?: string
          lobby_id: string
          ready?: boolean
          slot?: number
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          lobby_id?: string
          ready?: boolean
          slot?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lobby_players_lobby_id_fkey"
            columns: ["lobby_id"]
            isOneToOne: false
            referencedRelation: "game_lobbies"
            referencedColumns: ["id"]
          },
        ]
      }
      login_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          minecraft_ign: string | null
          status: string
          used: boolean
          user_id: string | null
        }
        Insert: {
          code: string
          created_at?: string
          expires_at?: string
          id?: string
          minecraft_ign?: string | null
          status?: string
          used?: boolean
          user_id?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          minecraft_ign?: string | null
          status?: string
          used?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      matchmaking_queue: {
        Row: {
          game: string
          id: string
          joined_at: string
          match_id: string | null
          user_id: string
        }
        Insert: {
          game: string
          id?: string
          joined_at?: string
          match_id?: string | null
          user_id: string
        }
        Update: {
          game?: string
          id?: string
          joined_at?: string
          match_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      news_posts: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          pinned: boolean
          title: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          pinned?: boolean
          title: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          pinned?: boolean
          title?: string
        }
        Relationships: []
      }
      online_presence: {
        Row: {
          last_seen: string
          user_id: string
        }
        Insert: {
          last_seen?: string
          user_id: string
        }
        Update: {
          last_seen?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          coins: number
          created_at: string
          id: string
          losses: number
          minecraft_ign: string
          updated_at: string
          username: string
          wallet_usd: number
          wins: number
        }
        Insert: {
          avatar_url?: string | null
          coins?: number
          created_at?: string
          id: string
          losses?: number
          minecraft_ign?: string
          updated_at?: string
          username: string
          wallet_usd?: number
          wins?: number
        }
        Update: {
          avatar_url?: string | null
          coins?: number
          created_at?: string
          id?: string
          losses?: number
          minecraft_ign?: string
          updated_at?: string
          username?: string
          wallet_usd?: number
          wins?: number
        }
        Relationships: []
      }
      site_visitors: {
        Row: {
          id: string
          path: string | null
          user_id: string | null
          visited_at: string
        }
        Insert: {
          id?: string
          path?: string | null
          user_id?: string | null
          visited_at?: string
        }
        Update: {
          id?: string
          path?: string | null
          user_id?: string | null
          visited_at?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          admin_reply: string | null
          created_at: string
          id: string
          message: string
          replied_at: string | null
          replied_by: string | null
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_reply?: string | null
          created_at?: string
          id?: string
          message: string
          replied_at?: string | null
          replied_by?: string | null
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_reply?: string | null
          created_at?: string
          id?: string
          message?: string
          replied_at?: string | null
          replied_by?: string | null
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tictactoe_matches: {
        Row: {
          board: string[]
          created_at: string
          current_turn: string
          id: string
          player_o: string
          player_x: string
          status: string
          updated_at: string
          winner: string | null
          winning_line: number[] | null
        }
        Insert: {
          board?: string[]
          created_at?: string
          current_turn?: string
          id?: string
          player_o: string
          player_x: string
          status?: string
          updated_at?: string
          winner?: string | null
          winning_line?: number[] | null
        }
        Update: {
          board?: string[]
          created_at?: string
          current_turn?: string
          id?: string
          player_o?: string
          player_x?: string
          status?: string
          updated_at?: string
          winner?: string | null
          winning_line?: number[] | null
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          note: string | null
          processed_at: string | null
          processed_by: string | null
          status: string
          type: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          note?: string | null
          processed_at?: string | null
          processed_by?: string | null
          status?: string
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          note?: string | null
          processed_at?: string | null
          processed_by?: string | null
          status?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallet_orders: {
        Row: {
          amount_usd: number
          bot_command: string
          completed_at: string | null
          created_at: string
          expires_at: string
          id: string
          kind: string
          short_token: string
          status: string
          user_id: string
        }
        Insert: {
          amount_usd: number
          bot_command: string
          completed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          kind: string
          short_token: string
          status?: string
          user_id: string
        }
        Update: {
          amount_usd?: number
          bot_command?: string
          completed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          kind?: string
          short_token?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount_usd: number
          balance_after: number
          created_at: string
          id: string
          kind: string
          match_id: string | null
          meta: Json
          user_id: string
        }
        Insert: {
          amount_usd: number
          balance_after: number
          created_at?: string
          id?: string
          kind: string
          match_id?: string | null
          meta?: Json
          user_id: string
        }
        Update: {
          amount_usd?: number
          balance_after?: number
          created_at?: string
          id?: string
          kind?: string
          match_id?: string | null
          meta?: Json
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      creator_leaderboard: {
        Row: {
          code: string | null
          display_name: string | null
          id: string | null
          total_earned: number | null
          win_count: number | null
        }
        Relationships: []
      }
      player_leaderboard: {
        Row: {
          avatar_url: string | null
          id: string | null
          losses: number | null
          minecraft_ign: string | null
          total_lost: number | null
          total_won: number | null
          username: string | null
          wallet_usd: number | null
          wins: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      bot_apply_state: {
        Args: {
          p_new_state: Json
          p_next_turn: string
          p_state_id: string
          p_winner?: string
        }
        Returns: undefined
      }
      bot_apply_ttt: {
        Args: {
          p_board: string[]
          p_match_id: string
          p_next_turn: string
          p_status: string
          p_winner?: string
          p_winning_line?: number[]
        }
        Returns: undefined
      }
      bot_webhook_login: {
        Args: { p_code: string; p_mc: string }
        Returns: Json
      }
      cancel_withdraw_order: {
        Args: { p_order_id: string; p_reason?: string }
        Returns: {
          amount_usd: number
          bot_command: string
          completed_at: string | null
          created_at: string
          expires_at: string
          id: string
          kind: string
          short_token: string
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "wallet_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_withdraw_order: {
        Args: { p_order_id: string }
        Returns: {
          amount_usd: number
          bot_command: string
          completed_at: string | null
          created_at: string
          expires_at: string
          id: string
          kind: string
          short_token: string
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "wallet_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      forfeit_match: {
        Args: { p_match_id: string; p_opponent: string; p_stake: number }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_lobby_member: {
        Args: { _lobby_id: string; _user_id: string }
        Returns: boolean
      }
      request_withdraw: {
        Args: { p_amount: number }
        Returns: {
          amount_usd: number
          bot_command: string
          completed_at: string | null
          created_at: string
          expires_at: string
          id: string
          kind: string
          short_token: string
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "wallet_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settle_match: {
        Args: {
          p_loser: string
          p_match_id: string
          p_stake: number
          p_winner: string
        }
        Returns: Json
      }
      verify_login_code: {
        Args: { p_code: string; p_ign: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
