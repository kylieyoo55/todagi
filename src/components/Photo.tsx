import { Image, type ImageProps } from "expo-image";

export function Photo(props: ImageProps) {
  return (
    <Image
      cachePolicy="memory-disk"
      transition={150}
      contentFit="cover"
      placeholder={require("../../assets/logo-mark.png")}
      placeholderContentFit="contain"
      onError={(event) => console.warn("Photo failed to load:", event.error)}
      {...props}
    />
  );
}
