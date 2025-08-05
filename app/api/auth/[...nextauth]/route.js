import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

export const authConfig = {
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        // Basic implementation - replace with your actual auth logic
        if (credentials?.email && credentials?.password) {
          return { 
            id: "1", 
            name: "Admin", 
            email: credentials.email,
            isAdmin: true
          };
        }
        return null;
      }
    })
  ],
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/auth/signin",
  },
  callbacks: {
    async session({ session, token }) {
      if (session.user) {
        session.user.isAdmin = token.isAdmin;
      }
      return session;
    },
    async jwt({ token, user }) {
      if (user) {
        token.isAdmin = user.isAdmin;
      }
      return token;
    }
  }
};

export const { 
  handlers: { GET, POST },
  auth,
  signIn,
  signOut 
} = NextAuth(authConfig);
