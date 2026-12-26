import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/react'
import './App.css'

function App() {
  return (
    <>
      <header className="app-header">
        <span className="brand">Yapper</span>
        <nav className="auth-controls">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button type="button" className="auth-btn">
                Sign in
              </button>
            </SignInButton>
            <SignUpButton mode="modal">
              <button type="button" className="auth-btn">
                Sign up
              </button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <UserButton />
          </Show>
        </nav>
      </header>

    </>
  )
}

export default App
