// import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/react'
// import { Button } from '@heroui/react';
import { Navigate, Route, Routes } from 'react-router';
import { ThemeProvider } from './context/ThemeContext';
import { WallpaperProvider } from './context/WallpaperContext';
import ChatPage from './pages/ChatPage';
import AuthPage from './pages/AuthPage';
import { useAuth } from '@clerk/react';


function App() {
  const { isSignedIn, isLoaded } = useAuth();
  return (
    <ThemeProvider>
      <WallpaperProvider>
        {/* <div className="min-h-screen bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
          <header className="mx-auto flex max-w-6xl items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
            <span className="text-xl font-semibold tracking-tight">Yapper</span>
            <nav className="flex items-center gap-2.5">
              <Show when="signed-out">
                <SignInButton mode="modal">
                  <button
                    type="button"
                    className="cursor-pointer rounded-md border border-zinc-300 bg-transparent px-3.5 py-1.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Sign in
                  </button>
                </SignInButton>
                <Button>
                  My Button
                </Button>
                <SignUpButton mode="modal">
                  <button
                    type="button"
                    className="cursor-pointer rounded-md bg-violet-600 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-violet-500"
                  >
                    Sign up
                  </button>
                </SignUpButton>
              </Show>
              <Show when="signed-in">
                <UserButton />
              </Show>
            </nav>
          </header>
        </div> */}
        <Routes>
          <Route path="/" element={isSignedIn ? <ChatPage /> : <Navigate to={"/auth"} replace />} />
          <Route path="/auth" element={!isSignedIn ? <AuthPage /> : <Navigate to={"/chat"} replace />} />
        </Routes>
      </WallpaperProvider>
    </ThemeProvider>
  )
}

export default App
