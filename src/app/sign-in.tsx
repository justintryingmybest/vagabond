import { Screen } from '@/components/screen';
import { SignInForm } from '@/components/sign-in-form';

export default function SignInScreen() {
  return (
    <Screen title="TripFork" subtitle="Plan trips with friends, then share them for others to fork.">
      <SignInForm />
    </Screen>
  );
}
