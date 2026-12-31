import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router";
import { useAuth } from "@clerk/react";
import { Toaster } from "react-hot-toast";
import { ThemeProvider } from "./context/ThemeContext";
import { WallpaperProvider } from "./context/WallpaperContext";
import ChatPage from "./pages/ChatPage";
import AuthPage from "./pages/AuthPage";
import PageLoader from "./components/PageLoader";
import { ServerStatusBanner } from "./components/ServerStatusBanner";
import { ensureSharedSocket } from "./lib/socket";
import { useAuthStore } from "./store/useAuthStore";

function App() {
  const { isSignedIn, isLoaded } = useAuth();

  const clearAuth = useAuthStore((state) => state.clearAuth);
  const checkAuth = useAuthStore((state) => state.checkAuth);
  const isCheckingAuth = useAuthStore((state) => state.isCheckingAuth);

  // Start the single shared Socket.IO connection early so Render begins waking up
  // on both the login page and authenticated routes. Never disconnect on unmount
  // so React Strict Mode and route transitions reuse the same socket.
  useEffect(() => {
    ensureSharedSocket();
  }, []);

  useEffect(() => {
    if (!isLoaded) return;

    if (isSignedIn) checkAuth();
    else clearAuth();
  }, [checkAuth, clearAuth, isLoaded, isSignedIn]);

  const showPageLoader = !isLoaded || (isSignedIn && isCheckingAuth);

  return (
    <ThemeProvider>
      <WallpaperProvider>
        {showPageLoader ? (
          <PageLoader />
        ) : (
          <Routes>
            <Route path="/" element={isSignedIn ? <ChatPage /> : <Navigate to={"/auth"} replace />} />
            <Route path="/auth" element={!isSignedIn ? <AuthPage /> : <Navigate to={"/"} replace />} />
          </Routes>
        )}
        <ServerStatusBanner />
        <Toaster />
      </WallpaperProvider>
    </ThemeProvider>
  );
}

export default App;
